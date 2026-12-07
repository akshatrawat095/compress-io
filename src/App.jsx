import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { motion, AnimatePresence, Reorder, useMotionValue, useSpring, useTransform, useAnimate, useMotionTemplate } from "framer-motion";
import NumberFlow from "@number-flow/react";
import StudioBackground from "./components/StudioBackground";
import CinematicIntro from "./components/CinematicIntro";
import Icon from "./components/Icon";
import FileQueueItem from "./components/FileQueueItem";
import DashboardHeader from "./components/DashboardHeader";
import SettingsDeck from "./components/SettingsDeck";
import UpdaterModal from "./components/UpdaterModal";
import EngineSetupModal from "./components/EngineSetupModal";
import ReleaseNotesModal from "./components/ReleaseNotesModal";
import ErrorToast from "./components/ErrorToast";
import { useUpdater } from "./hooks/useUpdater";
import { useFfmpegRuntime } from "./hooks/useFfmpegRuntime";
import { useCompressionQueue } from "./hooks/useCompressionQueue";
import { openOfficialLink } from "./utils/externalLinks";

const FALLBACK_APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.1.65";

export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const updater = useUpdater();
  const ffmpegRuntime = useFfmpegRuntime();
  const [appVersion, setAppVersion] = useState(FALLBACK_APP_VERSION);
  const [showReleaseNotes, setShowReleaseNotes] = useState(false);
  const [releaseModalTab, setReleaseModalTab] = useState("notes");
  const [releaseMarkdown, setReleaseMarkdown] = useState("");
  const releaseNotesCheckedVersionRef = useRef(null);

  const [useGpu, setUseGpu] = useState(true);
  const [dimSettings, setDimSettings] = useState({ width: "", height: "" });
  const [targetSizeEnabled, setTargetSizeEnabled] = useState(false);
  const [targetSize, setTargetSize] = useState("");
  const [targetSizeUnit, setTargetSizeUnit] = useState("MB");
  const [targetFormat, setTargetFormat] = useState("same");

  const [showComparison, setShowComparison] = useState(false);
  const [sliderPos, setSliderPos] = useState(50);
  const [originalImgSrc, setOriginalImgSrc] = useState("");
  const [compressedImgSrc, setCompressedImgSrc] = useState("");

  const rawProgress = useMotionValue(0);
  const springProgress = useSpring(rawProgress, { stiffness: 60, damping: 18 });
  const auraOpacity = useTransform(springProgress, [0, 50, 100], [0.06, 0.15, 0.45]);
  const auraRadius = useTransform(springProgress, [0, 100], [220, 500]);

  const [successScope, animateSuccess] = useAnimate();
  const sliderX = useMotionValue(50);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const glowBorder = useMotionTemplate`radial-gradient(${auraRadius}px circle at ${mouseX}px ${mouseY}px, rgba(138,162,130,${auraOpacity}), rgba(66,79,60,0.06) 60%, transparent 100%)`;

  const resetDimensions = useCallback(() => {
    setDimSettings({ width: "", height: "" });
  }, []);

  const hideIntroOnStartup = useCallback(() => {
    setShowIntro(false);
  }, []);

  const queue = useCompressionQueue({
    ffmpegReady: ffmpegRuntime.isReady,
    useGpu,
    dimSettings,
    resetDimensions,
    targetSizeEnabled,
    targetSize,
    targetSizeUnit,
    targetFormat,
    rawProgress,
    onStartupFiles: hideIntroOnStartup,
  });

  const openInfoModal = useCallback((tab = "notes") => {
    setReleaseModalTab(tab);
    setShowReleaseNotes(true);
  }, []);

  useEffect(() => {
    getVersion()
      .then((ver) => {
        if (ver) setAppVersion(String(ver).replace(/^v/i, ""));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (showIntro || !ffmpegRuntime.isReady || updater.isModalOpen) return;
    if (releaseNotesCheckedVersionRef.current === appVersion) return;
    releaseNotesCheckedVersionRef.current = appVersion;

    try {
      const notesStorageKey = `compress_io_release_notes_${appVersion}`;
      const pendingRaw = localStorage.getItem("compress_io_pending_release_notes");
      if (pendingRaw) {
        const pending = JSON.parse(pendingRaw);
        if (pending?.version === appVersion && pending.body) {
          localStorage.setItem(notesStorageKey, pending.body);
          setReleaseMarkdown(pending.body);
        }
        localStorage.removeItem("compress_io_pending_release_notes");
      } else {
        const cachedNotes = localStorage.getItem(notesStorageKey);
        if (cachedNotes) {
          setReleaseMarkdown(cachedNotes);
        }
      }

      const lastSeen = localStorage.getItem("compress_io_last_seen_version");
      if (lastSeen !== appVersion) {
        openInfoModal("notes");
      }
    } catch {
      // Local storage can be restricted in hardened WebView contexts
    }
  }, [appVersion, showIntro, ffmpegRuntime.isReady, updater.isModalOpen, openInfoModal]);

  const dismissReleaseNotes = useCallback(() => {
    try {
      localStorage.setItem("compress_io_last_seen_version", appVersion);
    } catch {
      // Ignore storage write errors
    }
    setShowReleaseNotes(false);
  }, [appVersion]);

  useEffect(() => {
    if (queue.successData && successScope.current) {
      animateSuccess(
        successScope.current,
        {
          scale: [1, 1.05, 1],
          boxShadow: [
            "0 0 0px rgba(138,162,130,0)",
            "0 0 40px rgba(138,162,130,0.32)",
            "0 0 0px rgba(138,162,130,0)",
          ],
        },
        { duration: 0.8, times: [0, 0.5, 1] },
      );
    }
  }, [queue.successData, animateSuccess, successScope]);

  const handleStartJob = useCallback(() => {
    if (queue.fileQueue.length === 0) return;
    if (!ffmpegRuntime.isReady) {
      ffmpegRuntime.openSetup();
      return;
    }
    queue.startJob();
  }, [queue, ffmpegRuntime]);

  const viewComparison = useCallback(async (file) => {
    setSliderPos(50);
    sliderX.set(50);
    if (!file.finalPath || file.type !== "IMG") return;

    setOriginalImgSrc("");
    setCompressedImgSrc("");

    try {
      const origBytes = await invoke("read_file_bytes", { path: file.path });
      const compBytes = await invoke("read_file_bytes", { path: file.finalPath });

      setOriginalImgSrc(URL.createObjectURL(new Blob([new Uint8Array(origBytes)])));
      setCompressedImgSrc(URL.createObjectURL(new Blob([new Uint8Array(compBytes)])));
      setShowComparison(true);
    } catch (e) {
      console.error("Could not load preview:", e);
      queue.setErrorToast("Could not load preview.");
    }
  }, [sliderX, queue]);

  const closeComparison = useCallback(() => {
    setShowComparison(false);
    if (originalImgSrc) URL.revokeObjectURL(originalImgSrc);
    if (compressedImgSrc) URL.revokeObjectURL(compressedImgSrc);
    setOriginalImgSrc("");
    setCompressedImgSrc("");
  }, [originalImgSrc, compressedImgSrc]);

  const { successData, isDragging } = queue;

  return (
    <div
      onMouseMove={(e) => {
        mouseX.set(e.clientX);
        mouseY.set(e.clientY);
      }}
      onDragEnter={() => queue.setIsDragging(true)}
      onDragLeave={() => queue.setIsDragging(false)}
      onDragOver={(e) => {
        e.preventDefault();
        queue.setIsDragging(true);
      }}
      onDrop={() => queue.setIsDragging(false)}
      className="relative min-h-screen w-full flex items-center justify-center p-4 md:p-8 overflow-hidden selection:bg-studio-sage/30"
    >
      <StudioBackground
        progress={queue.progress}
        isProcessing={queue.isProcessing}
        isDarkMode={isDarkMode}
        mouseX={mouseX}
        mouseY={mouseY}
        isDragging={isDragging}
      />

      <AnimatePresence mode="wait">
        {showIntro && (
          <CinematicIntro key="intro" onComplete={() => setShowIntro(false)} isDarkMode={isDarkMode} />
        )}
      </AnimatePresence>

      <motion.main
        layout
        variants={{
          hidden: { opacity: 0 },
          visible: {
            opacity: 1,
            transition: {
              staggerChildren: 0.12,
              delayChildren: 0.1,
            },
          },
        }}
        initial="hidden"
        animate={showIntro ? "hidden" : "visible"}
        style={{ borderImage: glowBorder }}
        className={`relative z-10 w-full max-w-xl studio-glass p-3 flex flex-col shadow-studio-2xl border transition-all duration-700 ${
          isDarkMode ? "border-[#8AA282]/15 bg-studio-obsidian/50" : "border-[#E2DFD5] bg-[#FAF9F5]/75"
        }`}
      >
        <motion.div
          variants={{
            hidden: { opacity: 0, y: -10 },
            visible: { opacity: 1, y: 0 },
          }}
          className="flex-none mb-2"
        >
          <DashboardHeader
            isDarkMode={isDarkMode}
            setIsDarkMode={setIsDarkMode}
            isProcessing={queue.isProcessing}
            updater={updater}
            ffmpegRuntime={ffmpegRuntime}
            appVersion={appVersion}
            onOpenReleaseNotes={() => openInfoModal("notes")}
          />
        </motion.div>

        <motion.section
          layout
          variants={{
            hidden: { y: 40, opacity: 0, filter: "blur(10px)" },
            visible: {
              y: 0,
              opacity: 1,
              filter: "blur(0px)",
              transition: { type: "spring", stiffness: 350, damping: 24 },
            },
          }}
          className="flex-1 overflow-y-auto custom-scrollbar pr-2 -mr-2 mt-1 mb-2 flex flex-col gap-2"
        >
          <AnimatePresence mode="wait">
            {queue.fileQueue.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex-1 flex flex-col items-center justify-start max-w-md w-full mx-auto p-2 gap-2"
              >
                <div
                  onClick={queue.handleFileSelect}
                  className={`p-2 rounded-[1rem] border-2 border-dashed flex flex-col items-center justify-center gap-1 group transition-all duration-700 min-h-[60px] w-full ${
                    isDarkMode
                      ? "bg-studio-obsidian/45 border-[#8AA282]/18 hover:border-studio-sage/50 hover:bg-studio-sage/8"
                      : "bg-[#F5F3EC]/90 border-[#D9D5C9] hover:border-studio-olive/45 hover:bg-[#EFECE4] shadow-sm"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-700 group-hover:rotate-90 group-hover:scale-110 ${
                      isDarkMode
                        ? "bg-studio-sage/15 text-studio-moss"
                        : "bg-[#FAF9F5] text-studio-forest shadow-md border border-[#E4E0D5]"
                    }`}
                  >
                    <Icon name="plus" className="w-4 h-4" stroke={2.5} />
                  </div>
                  <div className="text-center px-4">
                    <p className={`text-[9px] font-black uppercase tracking-widest ${isDarkMode ? "text-[#DCD9CF]" : "text-[#394135]"}`}>
                      Select or Drop Media
                    </p>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div key="queue" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-2">
                <div className="flex justify-between items-center px-2">
                  <span className={`text-[9px] font-black uppercase tracking-widest ${isDarkMode ? "text-[#9DA498]" : "text-[#6A7164]"}`}>
                    {queue.fileQueue.length} {queue.fileQueue.length === 1 ? "FILE" : "FILES"} QUEUED
                  </span>
                  <button
                    onClick={queue.clearAll}
                    disabled={queue.isProcessing}
                    className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-[#B85442] hover:text-[#9A3F30] transition-colors disabled:opacity-30"
                  >
                    <Icon name="trash" className="w-3 h-3" />
                    Clear
                  </button>
                </div>

                <Reorder.Group
                  axis="y"
                  values={queue.fileQueue}
                  onReorder={queue.setFileQueue}
                  className="flex flex-col gap-1.5 max-h-[180px] overflow-y-auto custom-scrollbar pr-1"
                >
                  {queue.fileQueue.map((file, i) => (
                    <FileQueueItem
                      key={file.path}
                      file={file}
                      index={i}
                      isDarkMode={isDarkMode}
                      isProcessing={queue.isProcessing}
                      currentIndex={queue.currentIndex}
                      progress={queue.progress}
                      onViewComparison={viewComparison}
                      onRemove={queue.removeFile}
                    />
                  ))}
                </Reorder.Group>
              </motion.div>
            )}
          </AnimatePresence>

          <SettingsDeck
            isDarkMode={isDarkMode}
            fileCount={queue.fileQueue.length}
            hasImages={queue.hasImages}
            hasVideos={queue.hasVideos}
            useGpu={useGpu}
            setUseGpu={setUseGpu}
            hwInfo={queue.hwInfo}
            dimSettings={dimSettings}
            setDimSettings={setDimSettings}
            isProcessing={queue.isProcessing}
            startJob={handleStartJob}
            stopJob={queue.stopJob}
            progress={queue.progress}
            timeLeft={queue.timeLeft}
            targetSizeEnabled={targetSizeEnabled}
            setTargetSizeEnabled={setTargetSizeEnabled}
            targetSize={targetSize}
            setTargetSize={setTargetSize}
            targetSizeUnit={targetSizeUnit}
            setTargetSizeUnit={setTargetSizeUnit}
            targetFormat={targetFormat}
            setTargetFormat={setTargetFormat}
          />
        </motion.section>

        <footer
          className={`flex-none pt-1.5 mt-1 border-t flex items-center justify-center gap-2 px-1 text-[9px] font-semibold tracking-wide ${
            isDarkMode ? "border-white/10 text-[#9DA498]" : "border-[#E2DFD5] text-[#666B54]"
          }`}
        >
          <button
            type="button"
            onClick={() => openInfoModal("about")}
            className={`truncate transition-colors cursor-pointer ${
              isDarkMode ? "hover:text-[#F2F0EB]" : "hover:text-[#232921]"
            }`}
          >
            &copy; 2026 Akshat Rawat &middot; Proprietary
          </button>

          <span className="opacity-35 flex-none" aria-hidden="true">&middot;</span>

          <div className="flex items-center gap-1.5 flex-none">
            <button
              type="button"
              onClick={() => openInfoModal("about")}
              className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                isDarkMode ? "text-[#BFC6BA] hover:text-studio-moss" : "text-[#555C50] hover:text-studio-forest"
              }`}
            >
              <Icon name="license" className="w-3 h-3" />
              <span>License</span>
            </button>
            <span className="opacity-35" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => openOfficialLink("repo")}
              aria-label="Open Compress I/O on GitHub"
              title="Open on GitHub"
              className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                isDarkMode ? "text-[#BFC6BA] hover:text-studio-moss" : "text-[#555C50] hover:text-studio-forest"
              }`}
            >
              <Icon name="github" className="w-3 h-3" />
              <span>GitHub</span>
            </button>
          </div>
        </footer>
      </motion.main>

      <AnimatePresence>
        {showComparison && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`fixed inset-0 z-[50000] backdrop-blur-2xl flex flex-col p-8 ${isDarkMode ? "bg-studio-obsidian/95" : "bg-studio-cream/95"}`}
          >
            <header className="flex justify-between items-center mb-8">
              <h2 className={`text-2xl font-black tracking-widest uppercase ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                Direct Preview Comparison
              </h2>
              <button
                onClick={closeComparison}
                className={`px-6 py-3 rounded-xl font-black uppercase text-[10px] tracking-widest transition-all ${
                  isDarkMode ? "bg-white/5 hover:bg-white/10 text-white" : "bg-white border border-slate-200 text-slate-600 shadow-sm hover:bg-slate-50"
                }`}
              >
                Close Suite
              </button>
            </header>
            <div className="flex-1 flex gap-8 items-center justify-center">
              <div className={`relative aspect-video w-full max-w-5xl rounded-[3rem] overflow-hidden border shadow-studio-xl ${isDarkMode ? "border-white/10" : "border-slate-200"}`}>
                <img src={originalImgSrc} className="absolute inset-0 w-full h-full object-contain" />
                <motion.div className="absolute inset-0 w-full h-full object-contain overflow-hidden" style={{ clipPath: `inset(0 0 0 ${sliderPos}%)` }}>
                  <img src={compressedImgSrc} className="w-full h-full object-contain" />
                </motion.div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={sliderPos}
                  onChange={(e) => setSliderPos(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
                />
                <div className="absolute top-0 bottom-0 w-1 bg-white shadow-xl z-10 pointer-events-none" style={{ left: `${sliderPos}%` }} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {successData && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`fixed inset-0 z-[10000] flex justify-center p-2 sm:p-4 overflow-y-auto ${
              isDarkMode ? "bg-[#0E130F]/85 backdrop-blur-md" : "bg-[#1D241C]/45 backdrop-blur-md"
            }`}
          >
            <motion.div
              ref={successScope}
              initial={{ y: 30, opacity: 0, scale: 0.95 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 20, opacity: 0, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              className={`relative max-w-lg w-full my-auto studio-glass p-5 sm:p-6 flex flex-col items-center text-center shadow-studio-2xl border ${
                isDarkMode ? "border-white/20" : "border-white/60"
              } rounded-[2rem] overflow-hidden`}
            >
              <div className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-white/10 to-transparent pointer-events-none" />

              <motion.div
                initial={{ scale: 0, rotate: -45 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", delay: 0.1 }}
                className="w-16 h-16 rounded-full flex items-center justify-center mb-3 shadow-lg z-10 bg-gradient-to-br from-studio-olive to-studio-forest shadow-[0_8px_24px_rgba(66,79,60,0.38)]"
              >
                <Icon name="compressLogo" className="w-8 h-8 text-white" stroke={1.5} />
              </motion.div>

              <motion.h2
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 }}
                className={`text-2xl font-black mb-1 italic uppercase tracking-widest z-10 ${
                  isDarkMode ? "text-white drop-shadow-md" : "text-slate-900 drop-shadow-sm"
                }`}
              >
                Compressed
              </motion.h2>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
                className={`mb-4 font-semibold text-xs z-10 ${isDarkMode ? "text-white/80" : "text-slate-600"}`}
              >
                {successData.count} {successData.count === 1 ? "asset has" : "assets have"} been successfully processed.
              </motion.p>

              {successData.origSize && successData.compSize && (() => {
                const savedBytes = successData.origSize - successData.compSize;
                const savedMB = savedBytes / (1024 * 1024);
                const savedPercent = Math.max(0, Math.round((savedBytes / successData.origSize) * 100));
                const origMB = (successData.origSize / (1024 * 1024)).toFixed(2);
                const compMB = (successData.compSize / (1024 * 1024)).toFixed(2);

                const metrics = [
                  { value: Math.floor(savedMB / 3.5), label: "high-res photos" },
                  { value: Math.floor(savedMB / 3.5), label: "MP3 songs" },
                  { value: Math.floor(savedMB / 1.5), label: "PDF documents" },
                  { value: Math.floor(savedMB / 1), label: "WhatsApp voice notes" },
                  { value: Math.floor(savedMB / 150), label: "minutes of 1080p video" },
                ];
                const funMetric = metrics.filter((m) => m.value >= 1).sort((a, b) => b.value - a.value)[0];

                return (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="w-full mb-4 z-10">
                    <div
                      className={`p-4 rounded-[1.5rem] border text-left flex flex-col gap-2 relative overflow-hidden shadow-inner ${
                        isDarkMode ? "bg-white/5 border-[#8AA282]/15" : "bg-[#F2F0EB] border-[#DFDCD2]"
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <span className={`text-[9px] font-black uppercase tracking-widest opacity-60 ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                          Original
                        </span>
                        <span className={`text-xs font-bold font-mono ${isDarkMode ? "text-slate-300" : "text-slate-700"}`}>{origMB} MB</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className={`text-[9px] font-black uppercase tracking-widest opacity-60 ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                          Compressed
                        </span>
                        <span className={`text-base font-black font-mono drop-shadow-sm ${isDarkMode ? "text-studio-moss" : "text-studio-forest"}`}>
                          <NumberFlow value={parseFloat(compMB)} format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }} /> MB
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className={`text-[9px] font-black uppercase tracking-widest opacity-60 ${isDarkMode ? "text-white" : "text-slate-900"}`}>
                          You Saved
                        </span>
                        <span className={`text-xs font-bold font-mono ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}>
                          <NumberFlow value={parseFloat(savedMB.toFixed(1))} /> MB ({savedPercent}%)
                        </span>
                      </div>

                      <div className="w-full h-1.5 bg-black/10 rounded-full mt-1 overflow-hidden relative">
                        <motion.div
                          initial={{ width: "0%" }}
                          animate={{ width: `${savedPercent}%` }}
                          transition={{ duration: 1.2, ease: "easeOut", delay: 0.6 }}
                          className="absolute left-0 top-0 h-full bg-gradient-to-r from-studio-forest via-studio-olive to-studio-sage shadow-[0_0_8px_rgba(138,162,130,0.6)] rounded-full"
                        />
                      </div>
                    </div>

                    {funMetric && (
                      <motion.div
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ delay: 0.8, type: "spring" }}
                        className={`mt-3 px-3 py-2 rounded-xl border flex items-center justify-center gap-2 shadow-sm ${
                          isDarkMode ? "bg-studio-sage/12 border-studio-sage/30 text-studio-moss" : "bg-[#EAEFE6] border-[#CED7C7] text-studio-forest"
                        }`}
                      >
                        <motion.div animate={{ rotate: [0, 15, -15, 0] }} transition={{ repeat: Infinity, duration: 2, repeatDelay: 1 }}>
                          <Icon name="lightbulb" className="w-4 h-4 flex-shrink-0 drop-shadow-md" />
                        </motion.div>
                        <span className="text-[11px] font-semibold leading-tight text-center">
                          You saved enough space for{" "}
                          <strong className="font-black text-xs">
                            <NumberFlow value={funMetric.value} /> {funMetric.label}
                          </strong>
                        </span>
                      </motion.div>
                    )}
                  </motion.div>
                );
              })()}

              <div className="flex gap-3 w-full mt-2 z-10">
                <motion.button
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 }}
                  onClick={async () => {
                    try {
                      await invoke("show_in_folder", { path: successData.path });
                    } catch (e) {
                      console.error("Failed to open folder:", e);
                    }
                  }}
                  className={`flex-1 p-3 rounded-[1rem] border flex items-center justify-center gap-2 group cursor-pointer transition-all hover:scale-[1.02] active:scale-95 ${
                    isDarkMode ? "bg-white/5 border-white/10 hover:bg-white/10" : "bg-slate-50 border-slate-200 hover:bg-white hover:shadow-md"
                  }`}
                >
                  <Icon name="folder" className={`w-4 h-4 ${isDarkMode ? "text-slate-400 group-hover:text-slate-200" : "text-slate-500 group-hover:text-slate-700"}`} stroke={2} />
                  <span className={`text-[10px] font-black uppercase tracking-widest ${isDarkMode ? "text-slate-300" : "text-slate-700"}`}>Show File</span>
                </motion.button>

                <motion.button
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 }}
                  onClick={() => queue.setSuccessData(null)}
                  className={`flex-1 p-3 rounded-[1rem] font-black uppercase tracking-widest text-[10px] flex items-center justify-center hover:scale-[1.02] active:scale-95 transition-all shadow-lg ${
                    isDarkMode ? "bg-[#F2F0EB] text-[#1D241C] hover:shadow-white/15" : "bg-studio-forest text-[#FAF9F5] hover:bg-studio-olive shadow-[0_8px_20px_rgba(66,79,60,0.28)]"
                  }`}
                >
                  DONE
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center pointer-events-none"
          >
            <div className={`absolute inset-0 backdrop-blur-xl transition-colors duration-700 ${isDarkMode ? "bg-[#0E130F]/92" : "bg-studio-moss/20"}`} />

            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
              className="relative flex flex-col items-center gap-8"
            >
              <div className="relative w-80 h-80 flex items-center justify-center">
                <motion.div
                  animate={{ x: [-2, 0, -2], y: [-2, 0, -2], opacity: [0.3, 0.6, 0.3] }}
                  transition={{ duration: 4, repeat: Infinity }}
                  className={`absolute top-0 left-0 w-14 h-14 border-t-2 border-l-2 shadow-[0_0_15px_rgba(255,255,255,0.05)] ${
                    isDarkMode ? "border-studio-sage" : "border-studio-forest"
                  }`}
                />
                <motion.div
                  animate={{ x: [2, 0, 2], y: [-2, 0, -2], opacity: [0.3, 0.6, 0.3] }}
                  transition={{ duration: 4, repeat: Infinity }}
                  className={`absolute top-0 right-0 w-14 h-14 border-t-2 border-r-2 shadow-[0_0_15px_rgba(255,255,255,0.05)] ${
                    isDarkMode ? "border-studio-sage" : "border-studio-forest"
                  }`}
                />
                <motion.div
                  animate={{ x: [-2, 0, -2], y: [2, 0, 2], opacity: [0.3, 0.6, 0.3] }}
                  transition={{ duration: 4, repeat: Infinity }}
                  className={`absolute bottom-0 left-0 w-14 h-14 border-b-2 border-l-2 shadow-[0_0_15px_rgba(255,255,255,0.05)] ${
                    isDarkMode ? "border-studio-sage" : "border-studio-forest"
                  }`}
                />
                <motion.div
                  animate={{ x: [2, 0, 2], y: [2, 0, 2], opacity: [0.3, 0.6, 0.3] }}
                  transition={{ duration: 4, repeat: Infinity }}
                  className={`absolute bottom-0 right-0 w-14 h-14 border-b-2 border-r-2 shadow-[0_0_15px_rgba(255,255,255,0.05)] ${
                    isDarkMode ? "border-studio-sage" : "border-studio-forest"
                  }`}
                />

                <div className="flex flex-col items-center gap-6">
                  <div
                    className={`w-28 h-28 rounded-3xl flex items-center justify-center border border-white/20 studio-glass shadow-2xl ${
                      isDarkMode ? "bg-white/5 shadow-[0_0_40px_rgba(0,0,0,0.5)]" : "bg-studio-sage/18"
                    }`}
                  >
                    <Icon
                      name="studioUpload"
                      className={`w-12 h-12 ${isDarkMode ? "text-studio-moss brightness-125" : "text-studio-forest"}`}
                      stroke={1.2}
                    />
                  </div>

                  <div className="flex flex-col items-center">
                    <h2 className={`text-3xl font-black uppercase tracking-[0.3em] text-center ${isDarkMode ? "text-white" : "text-slate-900"} drop-shadow-[0_0_20px_rgba(138,162,130,0.45)]`}>
                      DROP HERE
                    </h2>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ErrorToast error={queue.errorToast} isDarkMode={isDarkMode} onDismiss={() => queue.setErrorToast(null)} />
      <ReleaseNotesModal
        isOpen={showReleaseNotes}
        version={appVersion}
        markdownBody={releaseMarkdown}
        initialTab={releaseModalTab}
        onDismiss={dismissReleaseNotes}
        isDarkMode={isDarkMode}
      />
      <EngineSetupModal isDarkMode={isDarkMode} runtime={ffmpegRuntime} />
      <UpdaterModal isDarkMode={isDarkMode} updater={updater} />
    </div>
  );
}
