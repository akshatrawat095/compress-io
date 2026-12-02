import { useState, useEffect, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

/**
 * Checks whether a verified or bundled FFmpeg runtime is available locally and
 * bootstraps the one-time SHA-256-verified download without locking the UI if
 * launched offline.
 */
export function useFfmpegRuntime() {
  const [status, setStatus] = useState('checking'); // 'checking' | 'setting_up' | 'needs_setup' | 'ready' | 'error'
  const [stage, setStage] = useState('checking');
  const [progress, setProgress] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const isInstallingRef = useRef(false);

  const installRuntime = useCallback(async ({ silentOnFailure = false } = {}) => {
    if (isInstallingRef.current) {
      setIsModalOpen(true);
      return;
    }
    isInstallingRef.current = true;
    setStatus('setting_up');
    setStage('downloading');
    setProgress(0);
    setDownloadedBytes(0);
    setTotalBytes(0);
    setErrorMsg('');
    setIsModalOpen(true);

    try {
      await invoke('ensure_ffmpeg_runtime');
      setProgress(100);
      setStage('ready');
      setStatus('ready');
      setIsModalOpen(false);
    } catch (err) {
      const msg = String(err);
      setErrorMsg(msg);
      if (silentOnFailure) {
        // Offline or sandboxed first run: return smoothly to the dashboard
        // instead of trapping the user behind a startup error modal.
        setStatus('needs_setup');
        setIsModalOpen(false);
      } else {
        console.error('FFmpeg runtime setup failed:', err);
        setStatus('error');
        setIsModalOpen(true);
      }
    } finally {
      isInstallingRef.current = false;
    }
  }, []);

  useEffect(() => {
    let unlisten = null;
    let cancelled = false;

    const init = async () => {
      try {
        unlisten = await listen('ffmpeg-setup-progress', (event) => {
          if (cancelled) return;
          const payload = event.payload || {};
          if (payload.stage) setStage(payload.stage);
          if (typeof payload.percent === 'number') setProgress(payload.percent);
          if (typeof payload.downloadedBytes === 'number') setDownloadedBytes(payload.downloadedBytes);
          if (typeof payload.totalBytes === 'number') setTotalBytes(payload.totalBytes);
        });

        const res = await invoke('check_ffmpeg_runtime');
        if (cancelled) return;
        if (res?.ready) {
          setStage('ready');
          setProgress(100);
          setStatus('ready');
          setIsModalOpen(false);
        } else {
          await installRuntime({ silentOnFailure: true });
        }
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(String(err));
        setStatus('needs_setup');
        setIsModalOpen(false);
      }
    };

    init();

    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, [installRuntime]);

  const openSetup = useCallback(() => {
    installRuntime({ silentOnFailure: false });
  }, [installRuntime]);

  const closeModal = useCallback(() => {
    if (status !== 'setting_up') {
      setIsModalOpen(false);
    }
  }, [status]);

  return {
    status,
    stage,
    progress,
    downloadedBytes,
    totalBytes,
    errorMsg,
    isModalOpen,
    isReady: status === 'ready',
    retry: openSetup,
    openSetup,
    closeModal,
  };
}
