import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const ERROR_PATTERNS = [
  {
    match: /target size requires a lossy format/i,
    title: 'FORMAT MISMATCH',
    desc: 'Target-size compression needs a lossy image format rather than PNG or BMP.',
    hint: 'Change Output Format from "Same as Input" to JPG or WebP and retry.',
    icon: 'format',
  },
  {
    match: /cannot compress to this target size without reducing dimensions/i,
    title: 'TARGET TOO SMALL',
    desc: 'Even at lowest quality, this image still exceeds your requested size limit.',
    hint: 'Increase the target size or set smaller Width / Height dimensions.',
    icon: 'format',
  },
  {
    match: /target size is too small for this video/i,
    title: 'TARGET TOO SMALL',
    desc: 'The requested file size is too small for the length of this video.',
    hint: 'Choose a larger target file size or trim the clip shorter first.',
    icon: 'format',
  },
  {
    match: /no space left on device|not enough space|disk full/i,
    title: 'DISK FULL',
    desc: 'There is not enough free storage space to save the compressed file.',
    hint: 'Free up space on the destination drive and try again.',
    icon: 'missing',
  },
  {
    match: /permission denied|access is denied|being used by another process|read-only file system/i,
    title: 'CANNOT WRITE OUTPUT',
    desc: 'The destination folder is protected or the output file is open in another app.',
    hint: 'Save to a different folder (like Desktop or Documents) or close apps using that file.',
    icon: 'missing',
  },
  {
    match: /could not determine video duration|moov atom not found|invalid data found/i,
    title: 'UNREADABLE MEDIA FILE',
    desc: 'Could not read complete stream metadata from this file; the file may be incomplete or damaged.',
    hint: 'Make sure the file plays in your media player or re-export it first.',
    icon: 'engine',
  },
  {
    match: /not divisible by 2|height not divisible|width not divisible|unsupported codec|unknown decoder/i,
    title: 'UNSUPPORTED STREAM FORMAT',
    desc: 'This video or codec layout could not be converted automatically.',
    hint: 'Try disabling Hybrid Engine or converting the source clip to a standard MP4 first.',
    icon: 'format',
  },
  {
    match: /gpu encode failed.*code\s*(-?\d+)/i,
    title: 'HARDWARE ENCODER ISSUE',
    desc: 'Your graphics encoder could not process this clip and CPU fallback did not complete.',
    hint: 'Disable Hybrid Engine and retry, or check that your GPU drivers are up to date.',
    icon: 'gpu',
  },
  {
    match: /pass [12] failed.*code\s*(-?\d+)/i,
    title: 'TWO-PASS ENCODE FAILED',
    desc: 'Could not complete target-size encoding for this video.',
    hint: 'Try a slightly larger target file size or free up system memory.',
    icon: 'engine',
  },
  {
    match: /gif error/i,
    title: 'GIF EXPORT FAILED',
    desc: 'Could not create an optimized GIF from this clip.',
    hint: 'Try exporting as WebM or MP4 instead, or resize large clips before converting.',
    icon: 'engine',
  },
  {
    match: /input file not found/i,
    title: 'FILE NOT FOUND',
    desc: 'The queued file could not be found at its original location.',
    hint: 'Remove the item from the list and add it again.',
    icon: 'missing',
  },
  {
    match: /security error.*path traversal|security error.*only absolute paths/i,
    title: 'INVALID FILE PATH',
    desc: 'That file path could not be opened safely.',
    hint: 'Remove the file and add it again using drag-and-drop or the file picker.',
    icon: 'missing',
  },
  {
    match: /could not load preview/i,
    title: 'PREVIEW UNAVAILABLE',
    desc: 'Could not load the image preview in this window.',
    hint: 'Open the compressed file directly in its folder to check it.',
    icon: 'preview',
  },
  {
    match: /ffmpeg runtime|failed to find ffmpeg|failed to run ffmpeg|runtime not initialized/i,
    title: 'MEDIA ENGINE UNAVAILABLE',
    desc: 'The FFmpeg engine could not be found or started on this device.',
    hint: 'Use Setup Engine in the top bar, or check if security software blocked FFmpeg.',
    icon: 'engine',
  },
  {
    match: /network error|timed out|dns|failed to send request/i,
    title: 'CONNECTION ERROR',
    desc: 'Could not reach the server to download the required component.',
    hint: 'Check your internet connection and retry.',
    icon: 'engine',
  },
  {
    match: /error.*code\s*(-?\d+)/i,
    title: 'COULD NOT COMPRESS FILE',
    desc: 'The media encoder stopped before finishing this file.',
    hint: 'Retry with Hybrid Engine turned off, or test with a standard MP4 / JPG output format.',
    icon: 'engine',
  },
  {
    match: /wait failed/i,
    title: 'PROCESS INTERRUPTED',
    desc: 'The compression task stopped unexpectedly before finishing.',
    hint: 'Close heavy background apps to free memory and retry.',
    icon: 'engine',
  },
];

function formatTechnicalCause(raw) {
  const match = raw.match(/\(Code\s*-?\d+\):\s*(.+)$/i);
  if (!match) return null;
  const line = match[1].trim();
  if (!line || line === 'Unknown FFmpeg Error') return null;
  return line;
}

function parseError(raw) {
  const str = typeof raw === 'string' ? raw : String(raw);
  const matched = ERROR_PATTERNS.find((pattern) => pattern.match.test(str));
  if (matched) {
    return {
      ...matched,
      cause: matched.title === 'COULD NOT COMPRESS FILE' ? formatTechnicalCause(str) : null,
      raw: str,
    };
  }
  return {
    title: 'SOMETHING WENT WRONG',
    desc: 'Compression did not finish for this file.',
    cause: formatTechnicalCause(str),
    hint: 'Retry the operation, or check the technical log below if this continues.',
    icon: 'generic',
    raw: str,
  };
}

function ErrorIcon({ type }) {
  return (
    <div className="w-12 h-12 rounded-2xl bg-[#B85442]/15 border border-[#B85442]/30 text-[#C96452] flex items-center justify-center">
      <svg
        viewBox="0 0 24 24"
        className="w-6 h-6"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {type === 'format' && (
          <>
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
            <polyline points="14 2 14 8 20 8" />
            <path d="M9 15l2 2 4-4" />
          </>
        )}
        {type === 'gpu' && (
          <>
            <rect width="16" height="16" x="4" y="4" rx="2" />
            <path d="M9 9h6v6H9zM15 2v2M15 20v2M2 15h2M20 15h2M2 9h2M20 9h2M9 2v2M9 20v2" />
          </>
        )}
        {type === 'missing' && (
          <>
            <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
            <path d="M13 2v7h7" />
            <path d="M10 15l4-4M14 15l-4-4" />
          </>
        )}
        {(type === 'generic' || type === 'engine' || type === 'preview') && (
          <>
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </>
        )}
      </svg>
    </div>
  );
}

export default function ErrorToast({ error, isDarkMode, onDismiss }) {
  const parsed = error ? parseError(error) : null;

  return (
    <AnimatePresence>
      {error && parsed && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.18 } }}
          className={`fixed inset-0 z-[10001] flex items-center justify-center p-4 backdrop-blur-xl ${
            isDarkMode ? 'bg-[#0E130F]/85' : 'bg-[#1D241C]/45'
          }`}
          onClick={onDismiss}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 20, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 12, opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className={`relative max-w-md w-full rounded-[2rem] overflow-hidden overflow-y-auto max-h-[85vh] shadow-2xl border ${
              isDarkMode
                ? 'bg-studio-obsidian/95 border-[#B85442]/30 text-[#F2F0EB]'
                : 'bg-[#FAF9F5]/95 border-[#E2DFD5] text-[#232921]'
            }`}
          >
            <div className="h-1 w-full bg-[#B85442]" />

            <div className="p-6 flex flex-col items-center text-center">
              <ErrorIcon type={parsed.icon} />

              <h2 className="mt-4 mb-1.5 text-lg font-black tracking-[0.12em] uppercase">
                {parsed.title}
              </h2>

              <p
                className={`text-xs font-medium leading-relaxed max-w-[340px] ${
                  isDarkMode ? 'text-[#C8CEC4]' : 'text-[#555C50]'
                }`}
              >
                {parsed.desc}
              </p>

              {parsed.cause && (
                <div
                  className={`mt-3 w-full p-3 rounded-xl border text-left ${
                    isDarkMode ? 'bg-white/5 border-white/10' : 'bg-[#F2F0EB] border-[#DFDCD2]'
                  }`}
                >
                  <span
                    className={`text-[8px] font-black uppercase tracking-[0.2em] block mb-1 ${
                      isDarkMode ? 'text-[#8C9488]' : 'text-[#6A7164]'
                    }`}
                  >
                    Reason
                  </span>
                  <p className={`text-[11px] font-mono leading-relaxed break-words ${isDarkMode ? 'text-[#BFC6BA]' : 'text-[#444B40]'}`}>
                    {parsed.cause}
                  </p>
                </div>
              )}

              {parsed.hint && (
                <div
                  className={`mt-3 w-full p-3 rounded-xl border text-left ${
                    isDarkMode ? 'bg-studio-sage/10 border-studio-sage/25' : 'bg-[#EAEFE6] border-[#CED7C7]'
                  }`}
                >
                  <span
                    className={`text-[8px] font-black uppercase tracking-[0.18em] block mb-0.5 ${
                      isDarkMode ? 'text-studio-moss' : 'text-studio-forest'
                    }`}
                  >
                    What To Try
                  </span>
                  <span className={`text-[11px] font-medium leading-snug ${isDarkMode ? 'text-[#DCE2D7]' : 'text-[#2D352B]'}`}>
                    {parsed.hint}
                  </span>
                </div>
              )}

              <details className={`mt-3 w-full text-left ${isDarkMode ? 'text-[#8C9488]' : 'text-[#6A7164]'}`}>
                <summary className="text-[8px] font-bold uppercase tracking-[0.2em] cursor-pointer hover:text-[#B85442] transition-colors select-none">
                  Technical Log
                </summary>
                <pre
                  className={`mt-2 p-2.5 rounded-lg text-[9px] font-mono leading-relaxed break-words whitespace-pre-wrap max-h-24 overflow-auto border ${
                    isDarkMode
                      ? 'bg-black/35 text-[#E4A599] border-white/10'
                      : 'bg-[#F2F0EB] text-[#9A3F30] border-[#DFDCD2]'
                  }`}
                >
                  {parsed.raw}
                </pre>
              </details>

              <button
                type="button"
                onClick={onDismiss}
                className={`mt-5 w-full py-3 rounded-xl font-black uppercase tracking-[0.2em] text-[10px] transition-all cursor-pointer ${
                  isDarkMode ? 'bg-[#F2F0EB] text-[#1D241C] hover:bg-white' : 'bg-studio-forest text-[#FAF9F5] hover:bg-studio-olive'
                }`}
              >
                Dismiss
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
