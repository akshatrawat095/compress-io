import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";

const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "bmp", "tiff"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "mkv", "avi", "mov", "webm", "flv", "wmv", "m4v", "ts", "ogv", "gif"]);
const AUDIO_EXTENSIONS = new Set(["mp3", "wav", "flac", "aac", "m4a", "ogg", "opus", "wma"]);

function classifyFileType(ext) {
  if (IMAGE_EXTENSIONS.has(ext)) return "IMG";
  if (VIDEO_EXTENSIONS.has(ext)) return "VID";
  if (AUDIO_EXTENSIONS.has(ext)) return "AUD";
  return "DOC";
}

function isSupportedMediaExt(ext) {
  return IMAGE_EXTENSIONS.has(ext) || VIDEO_EXTENSIONS.has(ext) || AUDIO_EXTENSIONS.has(ext);
}

function formatDurationSeconds(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "Calculating...";
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total}s`;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
}

function resolveTargetSizeKb(targetSize, targetSizeUnit) {
  const parsed = parseFloat(targetSize);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  if (targetSizeUnit === "MB") return parsed * 1024;
  if (targetSizeUnit === "GB") return parsed * 1024 * 1024;
  return parsed;
}

function resolveTargetExtension(file, targetSizeEnabled, targetFormat) {
  return targetSizeEnabled && targetFormat !== "same" ? targetFormat : file.ext;
}

export function useCompressionQueue({
  ffmpegReady,
  useGpu,
  dimSettings,
  resetDimensions,
  targetSizeEnabled,
  targetSize,
  targetSizeUnit,
  targetFormat,
  rawProgress,
  onStartupFiles,
}) {
  const [fileQueue, setFileQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hwInfo, setHwInfo] = useState({ tier: "cpu", encoder: "libx265", label: "Checking...", can_dual_engine: false });
  const [progress, setProgress] = useState(0);
  const [timeLeft, setTimeLeft] = useState(null);
  const [successData, setSuccessData] = useState(null);
  const [errorToast, setErrorToast] = useState(null);

  const compressStartTimeRef = useRef(0);
  const lastEtaRef = useRef(0);
  const smoothedSpeedRef = useRef(0);
  const isBatchPoolRef = useRef(false);
  const batchTotalCountRef = useRef(0);
  const batchCompletedRef = useRef(0);
  const activeJobProgressRef = useRef({});
  const isStoppingRef = useRef(false);

  useEffect(() => {
    if (!ffmpegReady) return;
    invoke("detect_hardware_tier")
      .then((info) => {
        if (info) setHwInfo(info);
      })
      .catch(() => {
        setHwInfo({ tier: "cpu", encoder: "libx265", label: "Tuned CPU", can_dual_engine: false });
      });
  }, [ffmpegReady]);

  useEffect(() => {
    let unlistenTelemetry;

    const setupTelemetry = async () => {
      unlistenTelemetry = await listen("ffmpeg-telemetry", (event) => {
        if (isStoppingRef.current) return;
        const { job_id, current_secs, total_secs, speed, pass, total_passes, overall_percent, finalizing } = event.payload;

        if (isBatchPoolRef.current) {
          if (batchTotalCountRef.current <= 0) return;
          activeJobProgressRef.current[job_id || "default"] = Math.min(99, Math.max(0, overall_percent));
          const sumActive = Object.values(activeJobProgressRef.current).reduce((acc, v) => acc + v, 0);
          const batchPct = Math.min(99, Math.round(((batchCompletedRef.current * 100) + sumActive) / batchTotalCountRef.current));
          setProgress(batchPct);
          rawProgress.set(batchPct);

          const elapsedWall = (Date.now() - compressStartTimeRef.current) / 1000;
          if (elapsedWall >= 2.0 && batchPct >= 2) {
            const fraction = batchPct / 100;
            const eta = elapsedWall * ((1 - fraction) / fraction);
            setTimeLeft(`${batchCompletedRef.current}/${batchTotalCountRef.current} · ${formatDurationSeconds(Math.max(1, Math.round(eta)))}`);
          }
          return;
        }

        const pct = Math.min(99, Math.max(0, Math.round(overall_percent)));
        setProgress(pct);
        rawProgress.set(pct);

        if (finalizing && pct >= 99) {
          setTimeLeft("Finalizing stream...");
          return;
        }

        const elapsedWall = (Date.now() - compressStartTimeRef.current) / 1000;
        const passPrefix = total_passes === 2 ? `Pass ${pass}/2 · ` : "";

        if (elapsedWall < 1.5 || total_secs <= 0 || current_secs < 0.25) {
          setTimeLeft(`${passPrefix}Calculating...`);
          return;
        }

        if (speed > 0.01) {
          smoothedSpeedRef.current = smoothedSpeedRef.current > 0
            ? (smoothedSpeedRef.current * 0.85) + (speed * 0.15)
            : speed;
        }

        const effSpeed = smoothedSpeedRef.current;
        const fraction = Math.max(0.005, overall_percent / 100);
        const wallEta = elapsedWall * ((1 - fraction) / fraction);
        let rawEta = -1;

        if (total_passes === 2) {
          if (pass === 1 && effSpeed > 0.01) {
            const pass1Rem = Math.max(0, total_secs - current_secs) / effSpeed;
            const pass2Est = (total_secs / effSpeed) * 1.1;
            const speedEta = pass1Rem + pass2Est;
            rawEta = fraction >= 0.08 ? (0.6 * speedEta + 0.4 * wallEta) : speedEta;
          } else if (pass === 2 && effSpeed > 0.01) {
            const pass2Rem = Math.max(0, total_secs - current_secs) / effSpeed;
            rawEta = (0.7 * pass2Rem) + (0.3 * wallEta);
          } else {
            rawEta = wallEta;
          }
        } else {
          const mediaRem = Math.max(0, total_secs - current_secs);
          if (effSpeed > 0.01) {
            const speedEta = mediaRem / effSpeed;
            rawEta = fraction >= 0.03 ? (0.65 * speedEta + 0.35 * wallEta) : speedEta;
          } else {
            rawEta = wallEta;
          }
        }

        if (rawEta >= 0 && Number.isFinite(rawEta)) {
          const prev = lastEtaRef.current;
          const dampedEta = (prev > 0 && Math.abs(rawEta - prev) < prev * 0.5)
            ? (prev * 0.7) + (rawEta * 0.3)
            : rawEta;
          lastEtaRef.current = dampedEta;
          setTimeLeft(`${passPrefix}${formatDurationSeconds(Math.max(1, Math.round(dampedEta)))}`);
        }
      });
    };

    setupTelemetry();
    return () => {
      if (unlistenTelemetry) unlistenTelemetry();
    };
  }, [rawProgress]);

  const enqueuePaths = useCallback((paths) => {
    const newFiles = paths
      .filter((filePath) => isSupportedMediaExt(filePath.split(".").pop().toLowerCase()))
      .map((filePath) => {
        const ext = filePath.split(".").pop().toLowerCase();
        return {
          path: filePath,
          name: filePath.split(/[\\/]/).pop(),
          ext,
          type: classifyFileType(ext),
          status: "queued",
          finalPath: null,
        };
      });

    if (newFiles.length === 0) return;

    setFileQueue((prev) => {
      const combined = [...prev, ...newFiles];
      return combined.filter((v, i, a) => a.findIndex((v2) => v2.path === v.path) === i);
    });

    setProgress(0);
    setTimeLeft(null);
    smoothedSpeedRef.current = 0;
    lastEtaRef.current = 0;
    resetDimensions();
  }, [resetDimensions]);

  useEffect(() => {
    invoke("take_startup_files")
      .then((files) => {
        if (Array.isArray(files) && files.length > 0) {
          onStartupFiles?.();
          enqueuePaths(files);
        }
      })
      .catch(() => {});
  }, [enqueuePaths, onStartupFiles]);

  useEffect(() => {
    let unlistenEnter, unlistenLeave, unlistenDrop;

    const setupDragListeners = async () => {
      unlistenEnter = await listen("tauri://drag-enter", () => setIsDragging(true));
      unlistenLeave = await listen("tauri://drag-leave", () => setIsDragging(false));
      unlistenDrop = await listen("tauri://drag-drop", (event) => {
        setIsDragging(false);
        const paths = event.payload?.paths || event.payload;
        if (Array.isArray(paths)) {
          enqueuePaths(paths);
        }
      });
    };

    setupDragListeners();
    return () => {
      if (unlistenEnter) unlistenEnter();
      if (unlistenLeave) unlistenLeave();
      if (unlistenDrop) unlistenDrop();
    };
  }, [enqueuePaths]);

  const handleFileSelect = useCallback(async () => {
    const selected = await open({
      multiple: true,
      filters: [{ name: "Media", extensions: ["jpg", "jpeg", "png", "webp", "mp4", "mkv", "avi", "mov", "webm", "mp3", "wav", "flac", "m4a", "ogg"] }],
    });
    if (selected && selected.length > 0) {
      enqueuePaths(selected);
    }
  }, [enqueuePaths]);

  const stopJob = useCallback(async () => {
    isStoppingRef.current = true;
    isBatchPoolRef.current = false;
    activeJobProgressRef.current = {};
    setIsProcessing(false);
    setTimeLeft(null);
    setCurrentIndex(null);
    setProgress(0);
    rawProgress.set(0);
    setFileQueue((prev) => prev.map((f) => (f.status === "processing" ? { ...f, status: "queued" } : f)));
    try {
      await invoke("stop_job");
    } catch (e) {
      console.error("Stop failed:", e);
    }
  }, [rawProgress]);

  const startJob = useCallback(async () => {
    isStoppingRef.current = false;
    setProgress(0);
    setTimeLeft(null);
    if (fileQueue.length === 0) return false;
    await invoke("clear_stop_flag").catch(() => {});

    setIsProcessing(true);
    rawProgress.set(0);
    smoothedSpeedRef.current = 0;
    lastEtaRef.current = 0;

    let outputFolder = "";
    let singleSavePath = "";

    if (fileQueue.length === 1) {
      const file = fileQueue[0];
      const targetExt = resolveTargetExtension(file, targetSizeEnabled, targetFormat);
      const baseName = file.name.substring(0, file.name.lastIndexOf("."));
      singleSavePath = await save({
        filters: [{ name: "Media", extensions: [targetExt] }],
        defaultPath: `${baseName}_compressed.${targetExt}`,
      });
      if (!singleSavePath) {
        setIsProcessing(false);
        return true;
      }
    } else {
      outputFolder = await open({
        directory: true,
        multiple: false,
        title: "Select Output Folder for Batch Processing",
      });
      if (!outputFolder) {
        setIsProcessing(false);
        return true;
      }
    }

    let localSuccessCount = 0;
    let thisRunOrig = 0;
    let thisRunComp = 0;

    const buildFinalPath = (file, idx) => {
      if (fileQueue.length === 1) return singleSavePath;
      const targetExt = resolveTargetExtension(file, targetSizeEnabled, targetFormat);
      const baseName = file.name.substring(0, file.name.lastIndexOf("."));
      const separator = outputFolder.includes("\\") ? "\\" : "/";
      return `${outputFolder}${separator}${baseName}_compressed_${Date.now()}_${idx}.${targetExt}`;
    };

    const markDone = (idx, finalPath, origSize, compSize) => {
      if (isStoppingRef.current) {
        setFileQueue((prev) => prev.map((f, j) => (j === idx ? { ...f, status: "queued" } : f)));
        return;
      }
      localSuccessCount += 1;
      thisRunOrig += origSize;
      thisRunComp += compSize;
      setFileQueue((prev) =>
        prev.map((f, j) => (j === idx ? { ...f, status: "done", finalPath, origSize, compSize } : f)),
      );
    };

    const handleJobFailure = (idx, err) => {
      if (isStoppingRef.current) {
        setFileQueue((prev) => prev.map((f, j) => (j === idx ? { ...f, status: "queued" } : f)));
        return;
      }
      console.error(err);
      setFileQueue((prev) => prev.map((f, j) => (j === idx ? { ...f, status: "error" } : f)));
      setErrorToast(String(err));
    };

    const readSize = async (path) => {
      try {
        return await invoke("get_file_size", { path });
      } catch {
        return 0;
      }
    };

    const targetKb = targetSizeEnabled ? resolveTargetSizeKb(targetSize, targetSizeUnit) : null;
    const widthArg = dimSettings.width || "0";
    const heightArg = dimSettings.height || "0";

    const compressSingleAsset = async (file, finalPath, gpuEnabled, jobId) => {
      if (file.type === "IMG") {
        if (targetKb) {
          await invoke("compress_image_target_size", { input: file.path, output: finalPath, targetSizeKb: targetKb, width: widthArg, height: heightArg });
        } else {
          await invoke("compress_image", { input: file.path, output: finalPath, width: widthArg, height: heightArg });
        }
      } else if (file.type === "AUD") {
        await invoke("compress_audio", { input: file.path, output: finalPath, jobId });
      } else if (targetKb) {
        await invoke("compress_video_target_size", { input: file.path, output: finalPath, targetSizeKb: targetKb, options: { autoGpu: gpuEnabled, jobId } });
      } else {
        await invoke("compress_video", { input: file.path, output: finalPath, options: { autoGpu: gpuEnabled, jobId } });
      }
    };

    const pendingIndices = fileQueue
      .map((f, idx) => (f.status !== "done" ? idx : -1))
      .filter((idx) => idx !== -1);

    const isPureImageBatch = pendingIndices.length > 1 && pendingIndices.every((idx) => fileQueue[idx].type === "IMG");
    const isDualEngineVideoBatch =
      pendingIndices.length > 1 &&
      !targetSizeEnabled &&
      useGpu &&
      hwInfo.can_dual_engine &&
      pendingIndices.every((idx) => fileQueue[idx].type === "VID");

    if (isPureImageBatch) {
      isBatchPoolRef.current = true;
      batchTotalCountRef.current = pendingIndices.length;
      batchCompletedRef.current = 0;
      activeJobProgressRef.current = {};
      compressStartTimeRef.current = Date.now();

      let cursor = 0;
      const totalInBatch = pendingIndices.length;
      const concurrency = Math.min(3, totalInBatch);
      setTimeLeft(`0 / ${totalInBatch} Images`);

      const worker = async () => {
        while (!isStoppingRef.current) {
          const pos = cursor++;
          if (pos >= pendingIndices.length) break;
          const idx = pendingIndices[pos];
          const file = fileQueue[idx];
          const outPath = buildFinalPath(file, idx);

          setFileQueue((prev) => prev.map((f, j) => (j === idx ? { ...f, status: "processing" } : f)));
          const origSize = await readSize(file.path);

          try {
            await compressSingleAsset(file, outPath, false, `img_${idx}`);
            const compSize = await readSize(outPath);
            markDone(idx, outPath, origSize, compSize);
          } catch (e) {
            handleJobFailure(idx, e);
          } finally {
            if (!isStoppingRef.current) {
              batchCompletedRef.current += 1;
              const doneNow = batchCompletedRef.current;
              const pct = Math.round((doneNow / totalInBatch) * 100);
              setProgress(pct);
              rawProgress.set(pct);
              const elapsed = (Date.now() - compressStartTimeRef.current) / 1000;
              if (doneNow < totalInBatch && elapsed > 0.3) {
                const eta = (elapsed / doneNow) * (totalInBatch - doneNow);
                setTimeLeft(`${doneNow}/${totalInBatch} · ${formatDurationSeconds(Math.max(1, Math.round(eta)))}`);
              }
            }
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      isBatchPoolRef.current = false;
    } else if (isDualEngineVideoBatch) {
      isBatchPoolRef.current = true;
      batchTotalCountRef.current = pendingIndices.length;
      batchCompletedRef.current = 0;
      activeJobProgressRef.current = {};
      compressStartTimeRef.current = Date.now();

      let cursor = 0;
      const totalInBatch = pendingIndices.length;
      setTimeLeft(`Dual-Engine · 0/${totalInBatch}`);

      const runDualWorker = async (workerUseGpu) => {
        while (!isStoppingRef.current) {
          const pos = cursor++;
          if (pos >= pendingIndices.length) break;
          const idx = pendingIndices[pos];
          const file = fileQueue[idx];
          const outPath = buildFinalPath(file, idx);
          const jid = `vid_${idx}`;

          setFileQueue((prev) => prev.map((f, j) => (j === idx ? { ...f, status: "processing" } : f)));
          const origSize = await readSize(file.path);

          try {
            await compressSingleAsset(file, outPath, workerUseGpu, jid);
            const compSize = await readSize(outPath);
            markDone(idx, outPath, origSize, compSize);
          } catch (e) {
            handleJobFailure(idx, e);
          } finally {
            delete activeJobProgressRef.current[jid];
            batchCompletedRef.current += 1;
            if (!isStoppingRef.current && batchCompletedRef.current >= totalInBatch) {
              setProgress(100);
              rawProgress.set(100);
            }
          }
        }
      };

      await Promise.all([runDualWorker(true), runDualWorker(false)]);
      isBatchPoolRef.current = false;
      activeJobProgressRef.current = {};
    } else {
      isBatchPoolRef.current = false;
      for (const i of pendingIndices) {
        if (isStoppingRef.current) break;
        const file = fileQueue[i];

        setCurrentIndex(i);
        setFileQueue((prev) => prev.map((f, idx) => (idx === i ? { ...f, status: "processing" } : f)));

        if (file.type === "DOC") {
          setFileQueue((prev) => prev.map((f, idx) => (idx === i ? { ...f, status: "error" } : f)));
          continue;
        }

        const finalPath = buildFinalPath(file, i);
        const origSize = await readSize(file.path);

        try {
          compressStartTimeRef.current = Date.now();
          lastEtaRef.current = 0;
          smoothedSpeedRef.current = 0;
          setProgress(0);
          rawProgress.set(0);
          setTimeLeft("Calculating...");

          await compressSingleAsset(file, finalPath, useGpu, "single");
          if (isStoppingRef.current) {
            setFileQueue((prev) => prev.map((f, idx) => (idx === i ? { ...f, status: "queued" } : f)));
            break;
          }
          setProgress(100);
          rawProgress.set(100);

          const compSize = await readSize(finalPath);
          markDone(i, finalPath, origSize, compSize);
        } catch (e) {
          handleJobFailure(i, e);
          if (isStoppingRef.current) break;
        }
      }
    }

    const wasStopped = isStoppingRef.current;
    setIsProcessing(false);
    setTimeLeft(null);
    setCurrentIndex(null);
    if (wasStopped) {
      setProgress(0);
      rawProgress.set(0);
    } else if (localSuccessCount > 0) {
      const savedLocation = fileQueue.length === 1 ? singleSavePath : outputFolder;
      setSuccessData({ count: localSuccessCount, path: savedLocation, origSize: thisRunOrig, compSize: thisRunComp });
    }
    return true;
  }, [fileQueue, useGpu, hwInfo, dimSettings, targetSizeEnabled, targetSize, targetSizeUnit, targetFormat, rawProgress]);

  const removeFile = useCallback((indexToRemove) => {
    setFileQueue((prev) => {
      const next = prev.filter((_, i) => i !== indexToRemove);
      if (next.length === 0) setProgress(0);
      return next;
    });
  }, []);

  const clearAll = useCallback(() => {
    setFileQueue([]);
    setProgress(0);
  }, []);

  const hasImages = useMemo(() => (fileQueue.length > 0 ? fileQueue[0].type === "IMG" : false), [fileQueue]);
  const hasVideos = useMemo(() => (fileQueue.length > 0 ? fileQueue[0].type === "VID" : false), [fileQueue]);

  return {
    fileQueue,
    setFileQueue,
    currentIndex,
    isProcessing,
    isDragging,
    setIsDragging,
    hwInfo,
    progress,
    timeLeft,
    successData,
    setSuccessData,
    errorToast,
    setErrorToast,
    hasImages,
    hasVideos,
    handleFileSelect,
    removeFile,
    clearAll,
    startJob,
    stopJob,
  };
}
