import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const ERROR_PATTERNS = [
  {
    match: /target size requires a lossy format/i,
    title: 'FORMAT MISMATCH',
    desc: 'Target-size compression requires a lossy image format rather than PNG or BMP.',
    technical: 'Two-step quality binary search requires adjustable quantization (JPG/WebP).',
    suggestion: 'Switch Output Format from "Same as Input" to JPG or WebP and retry.',
    icon: 'format',
  },
  {
    match: /cannot compress to this target size without reducing dimensions/i,
    title: 'TARGET TOO SMALL',
    desc: 'Even at minimum quality, this image still exceeds your target byte budget.',
    technical: 'Exhausted encoder quality bounds without meeting target_bytes.',
    suggestion: 'Increase the target size or set smaller Width / Height dimensions.',
    icon: 'format',
  },
  {
    match: /gpu encode failed.*code\s*(\d+)/i,
    title: 'GPU ENCODE FAILED',
    desc: 'The hardware video encoder returned an error for this stream or driver configuration.',
    technical: 'Hardware HEVC backend returned a non-zero exit code during encode.',
    suggestion: 'Turn off Hybrid Engine to fall back to CPU x265, or update your GPU drivers.',
    icon: 'gpu',
  },
  {
    match: /could not determine video duration/i,
    title: 'DURATION UNKNOWN',
    desc: 'Could not read a valid duration from the container header to compute a target bitrate.',
    technical: 'Missing or N/A Duration header in FFmpeg stream probe output.',
    suggestion: 'Remux the video to a standard MP4/MKV container first and retry.',
    icon: 'engine',
  },
  {
    match: /target size is too small for this video/i,
    title: 'TARGET TOO SMALL',
    desc: 'The computed video bitrate falls below the minimum usable floor (< 50 kbps) for this runtime.',
    technical: 'Calculated video budget dropped under the 50 kbps floor after audio reservation.',
    suggestion: 'Raise the target file size or trim the clip duration first.',
    icon: 'format',
  },
  {
    match: /pass 1 failed.*code\s*(\d+)/i,
    title: 'ENCODE PASS 1 FAILED',
    desc: 'First-pass bitrate analysis failed for this input stream.',
    technical: 'FFmpeg pass-1 analysis returned a non-zero exit code.',
    suggestion: 'Disable Hybrid Engine or check whether the source stream plays cleanly.',
    icon: 'engine',
  },
  {
    match: /pass 2 failed.*code\s*(\d+)/i,
    title: 'ENCODE PASS 2 FAILED',
    desc: 'Second-pass compression failed while writing the final stream.',
    technical: 'FFmpeg pass-2 encode returned a non-zero exit code.',
    suggestion: 'Increase the target file size slightly or free up memory and disk space.',
    icon: 'engine',
  },
  {
    match: /gif error/i,
    title: 'GIF ENCODE FAILED',
    desc: 'Could not generate an optimized palette GIF from the input stream.',
    technical: 'palettegen / paletteuse filter graph exited with an error.',
    suggestion: 'Try exporting to WebM or MP4 instead, or downscale unusually large inputs.',
    icon: 'engine',
  },
  {
    match: /input file not found/i,
    title: 'FILE NOT FOUND',
    desc: 'The source file is no longer accessible at its queued path.',
    technical: 'Path::exists() returned false before launching FFmpeg.',
    suggestion: 'Remove the missing item and add the file again from its current folder.',
    icon: 'missing',
  },
  {
    match: /security error.*path traversal|security error.*only absolute paths/i,
    title: 'INVALID FILE PATH',
    desc: 'Rejected an invalid or relative path before reading from disk.',
    technical: 'read_file_bytes rejected a non-absolute or traversal path.',
    suggestion: 'Re-add the file using the standard picker or drag-and-drop.',
    icon: 'missing',
  },
  {
    match: /could not load preview/i,
    title: 'PREVIEW UNAVAILABLE',
    desc: 'Could not read image bytes to open the before/after comparison view.',
    technical: 'read_file_bytes failed while creating preview object URLs.',
    suggestion: 'Open the exported file directly in your folder to inspect it.',
    icon: 'preview',
  },
  {
    match: /ffmpeg runtime|failed to find ffmpeg|failed to run ffmpeg|runtime not initialized/i,
    title: 'MEDIA ENGINE UNAVAILABLE',
    desc: 'The verified FFmpeg runtime could not be located or launched.',
    technical: 'Runtime resolver or child spawn failed for the local FFmpeg executable.',
    suggestion: 'Use Setup Engine in the top bar or check whether security software blocked FFmpeg.',
    icon: 'engine',
  },
  {
    match: /error.*code\s*(\d+)/i,
    title: 'ENCODE FAILED',
    desc: 'FFmpeg exited with an error while processing this file.',
    technical: 'Check the raw error output below for the exact filter or codec message.',
    suggestion: 'Retry with Hybrid Engine disabled or try converting unusual inputs to MP4/JPG first.',
    icon: 'engine',
  },
  {
    match: /wait failed/i,
    title: 'PROCESS INTERRUPTED',
    desc: 'The active background job terminated before returning an exit status.',
    technical: 'OS child wait handle closed unexpectedly during processing.',
    suggestion: 'Free system memory and run the job again.',
    icon: 'engine',
  },
];

function parseError(raw) {
  const str = typeof raw === 'string' ? raw : String(raw);
  const matched = ERROR_PATTERNS.find((pattern) => pattern.match.test(str));
  if (matched) {
    return { ...matched, raw: str };
  }
  return {
    title: 'PROCESSING ERROR',
    desc: 'An unexpected error occurred during compression. See the raw log below for specifics.',
    technical: 'Unhandled backend error string returned across the Tauri command boundary.',
    suggestion: 'Retry the operation or check the raw output below.',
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

              <h2 className="mt-4 mb-1.5 text-lg font-black tracking-[0.14em] uppercase">
                {parsed.title}
              </h2>

              <p
                className={`text-xs font-medium leading-relaxed max-w-[340px] ${
                  isDarkMode ? 'text-[#C8CEC4]' : 'text-[#555C50]'
                }`}
              >
                {parsed.desc}
              </p>

              {parsed.technical && (
                <div
                  className={`mt-3 w-full p-3 rounded-xl border text-left ${
                    isDarkMode
                      ? 'bg-white/5 border-white/10'
                      : 'bg-[#F2F0EB] border-[#DFDCD2]'
                  }`}
                >
                  <span
                    className={`text-[8px] font-black uppercase tracking-[0.2em] block mb-1 ${
                      isDarkMode ? 'text-[#8C9488]' : 'text-[#6A7164]'
                    }`}
                  >
                    Details
                  </span>
                  <p
                    className={`text-[10px] font-mono leading-relaxed ${
                      isDarkMode ? 'text-[#BFC6BA]' : 'text-[#444B40]'
                    }`}
                  >
                    {parsed.technical}
                  </p>
                </div>
              )}

              {parsed.suggestion && (
                <div
                  className={`mt-3 w-full p-3 rounded-xl border text-left ${
                    isDarkMode
                      ? 'bg-studio-sage/10 border-studio-sage/25'
                      : 'bg-[#EAEFE6] border-[#CED7C7]'
                  }`}
                >
                  <span
                    className={`text-[8px] font-black uppercase tracking-[0.18em] block mb-0.5 ${
                      isDarkMode ? 'text-studio-moss' : 'text-studio-forest'
                    }`}
                  >
                    Suggested Fix
                  </span>
                  <span
                    className={`text-[11px] font-medium leading-snug ${
                      isDarkMode ? 'text-[#DCE2D7]' : 'text-[#2D352B]'
                    }`}
                  >
                    {parsed.suggestion}
                  </span>
                </div>
              )}

              <details
                className={`mt-3 w-full text-left ${
                  isDarkMode ? 'text-[#8C9488]' : 'text-[#6A7164]'
                }`}
              >
                <summary className="text-[8px] font-bold uppercase tracking-[0.2em] cursor-pointer hover:text-[#B85442] transition-colors select-none">
                  Raw Error Output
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
                  isDarkMode
                    ? 'bg-[#F2F0EB] text-[#1D241C] hover:bg-white'
                    : 'bg-studio-forest text-[#FAF9F5] hover:bg-studio-olive'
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
