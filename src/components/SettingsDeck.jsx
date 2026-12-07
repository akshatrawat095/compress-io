import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import Icon from "./Icon";
import MotionToggle from "./MotionToggle";
import MotionSelect from "./MotionSelect";

const SettingsDeck = React.memo(({
  isDarkMode,
  hasImages,
  hasVideos,
  useGpu,
  setUseGpu,
  hwInfo,
  dimSettings,
  setDimSettings,
  isProcessing,
  startJob,
  stopJob,
  progress,
  timeLeft,
  targetSizeEnabled,
  setTargetSizeEnabled,
  targetSize,
  setTargetSize,
  targetSizeUnit,
  setTargetSizeUnit,
  targetFormat,
  setTargetFormat,
}) => {
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.05,
        delayChildren: 0.1,
      },
    },
  };

  return (
    <motion.div
      layout
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="mt-1 flex flex-col items-center w-full"
    >
      <div
        className={`w-full flex flex-col gap-1.5 p-2.5 rounded-xl border transition-all duration-700 ${
          isDarkMode
            ? "bg-studio-obsidian/70 border-[#8AA282]/15 shadow-2xl"
            : "bg-[#FAF9F5]/85 border-[#E2DFD5] shadow-lg"
        }`}
      >
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Icon name="cpu" className={`w-2.5 h-2.5 ${isDarkMode ? "text-studio-sage" : "text-studio-forest"}`} />
            <span className={`text-[9px] font-black uppercase tracking-widest ${isDarkMode ? "text-[#ECEAE2]" : "text-[#242B22]"}`}>
              HYBRID ENGINE
            </span>
            {hwInfo?.label && (
              <span
                className={`text-[7px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${
                  useGpu && hwInfo.tier !== "cpu"
                    ? isDarkMode
                      ? "bg-studio-sage/15 border-studio-sage/35 text-studio-moss"
                      : "bg-studio-moss/20 border-studio-olive/25 text-studio-forest"
                    : isDarkMode
                      ? "bg-white/5 border-white/10 text-[#9DA498]"
                      : "bg-[#EFECE4] border-[#DCD8CD] text-[#5C6356]"
                }`}
              >
                {useGpu ? hwInfo.label : "Tuned CPU"}
              </span>
            )}
          </div>
          <MotionToggle checked={useGpu} onChange={setUseGpu} disabled={isProcessing} />
        </div>

        <div className={`h-px w-full ${isDarkMode ? "bg-[#8AA282]/12" : "bg-[#E6E2D8]"}`} />

        {hasImages && (
          <div className="flex flex-col gap-1">
            <label className={`text-[7px] font-black uppercase tracking-[0.1em] px-1 opacity-40 ${isDarkMode ? "text-slate-100" : "text-slate-900"}`}>
              Output Dimensions
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                placeholder="WIDTH"
                value={dimSettings.width}
                onChange={(e) => setDimSettings({ ...dimSettings, width: e.target.value })}
                className={`w-full bg-transparent border rounded-md px-2 py-1.5 text-[10px] outline-none focus:ring-1 focus:ring-studio-sage/40 transition-all font-bold ${
                  isDarkMode
                    ? "border-[#8AA282]/15 text-[#F2F0EB] placeholder:text-[#5E655B]"
                    : "border-[#DDD8CC] text-[#232921] placeholder:text-[#8E9487]"
                }`}
              />
              <input
                type="number"
                placeholder="HEIGHT"
                value={dimSettings.height}
                onChange={(e) => setDimSettings({ ...dimSettings, height: e.target.value })}
                className={`w-full bg-transparent border rounded-md px-2 py-1.5 text-[10px] outline-none focus:ring-1 focus:ring-studio-sage/40 transition-all font-bold ${
                  isDarkMode
                    ? "border-[#8AA282]/15 text-[#F2F0EB] placeholder:text-[#5E655B]"
                    : "border-[#DDD8CC] text-[#232921] placeholder:text-[#8E9487]"
                }`}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1 mt-1">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5">
              <Icon name="terminal" className={`w-2.5 h-2.5 ${isDarkMode ? "text-studio-lichen" : "text-studio-olive"}`} />
              <span className={`text-[9px] font-black uppercase tracking-widest ${isDarkMode ? "text-[#ECEAE2]" : "text-[#242B22]"}`}>
                TARGET SIZE
              </span>
            </div>
            <MotionToggle checked={targetSizeEnabled} onChange={setTargetSizeEnabled} isDarkMode={isDarkMode} />
          </div>

          <AnimatePresence mode="wait">
            {targetSizeEnabled && (
              <motion.div
                layoutId="targetSizeBox"
                initial={{ height: 0, opacity: 0, overflow: "hidden" }}
                animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
                exit={{ height: 0, opacity: 0, overflow: "hidden" }}
                className="flex flex-col gap-1.5 mt-1"
              >
                <div className={`p-2 rounded-xl border flex gap-1.5 items-center ${isDarkMode ? "bg-black/25 border-[#8AA282]/15" : "bg-[#F2F0EB]/85 border-[#DFDCD2]"}`}>
                  <input
                    type="number"
                    placeholder="SIZE (e.g. 8)"
                    value={targetSize}
                    onChange={(e) => setTargetSize(e.target.value)}
                    className={`w-2/3 bg-transparent border rounded-md px-2 py-1.5 text-[10px] outline-none focus:ring-1 focus:ring-studio-sage/45 transition-all font-bold ${
                      isDarkMode
                        ? "border-[#8AA282]/20 text-[#F2F0EB] placeholder:text-[#666E62]"
                        : "border-[#D5D0C3] text-[#232921] placeholder:text-[#8E9487]"
                    }`}
                  />
                  <div className="w-1/3">
                    <MotionSelect
                      value={targetSizeUnit}
                      isDarkMode={isDarkMode}
                      onChange={setTargetSizeUnit}
                      options={[
                        { value: "KB", label: "KB" },
                        { value: "MB", label: "MB" },
                        { value: "GB", label: "GB" },
                      ]}
                    />
                  </div>
                </div>

                <div className={`flex items-start gap-1.5 mt-0.5 px-1 opacity-70 ${isDarkMode ? "text-slate-400" : "text-slate-500"}`}>
                  <Icon name="info" className="w-3 h-3 flex-shrink-0 mt-0.5" stroke={2.5} />
                  <p className="text-[8px] font-medium leading-snug">
                    <span className="font-bold">Smart Limit:</span> Stops at 100% quality to prevent artificial file padding.
                  </p>
                </div>

                <div className={`p-2 rounded-xl border flex flex-col gap-1 ${isDarkMode ? "bg-black/25 border-[#8AA282]/15" : "bg-[#F2F0EB]/85 border-[#DFDCD2]"}`}>
                  <label className={`text-[7px] font-black uppercase tracking-[0.1em] opacity-40 ${isDarkMode ? "text-slate-100" : "text-slate-900"}`}>
                    OUTPUT FORMAT
                  </label>
                  <select
                    value={targetFormat}
                    onChange={(e) => setTargetFormat(e.target.value)}
                    className={`w-full border rounded-md px-2 py-1.5 text-[10px] outline-none font-bold ${
                      isDarkMode ? "bg-[#141B15] border-[#8AA282]/20 text-[#F2F0EB]" : "bg-[#FAF9F5] border-[#D5D0C3] text-[#232921]"
                    }`}
                  >
                    <option value="same">Same as Input</option>
                    {hasImages && (
                      <optgroup label="Images">
                        <option value="jpg">JPG</option>
                        <option value="jpeg">JPEG</option>
                        <option value="png">PNG</option>
                        <option value="webp">WebP</option>
                        <option value="bmp">BMP</option>
                        <option value="tiff">TIFF</option>
                      </optgroup>
                    )}
                    {hasVideos && (
                      <optgroup label="Videos">
                        <option value="mp4">MP4</option>
                        <option value="mkv">MKV</option>
                        <option value="avi">AVI</option>
                        <option value="mov">MOV</option>
                        <option value="webm">WebM</option>
                        <option value="flv">FLV</option>
                        <option value="wmv">WMV</option>
                        <option value="m4v">M4V</option>
                        <option value="ts">TS</option>
                        <option value="ogv">OGV</option>
                        <option value="gif">GIF</option>
                      </optgroup>
                    )}
                  </select>
                </div>

                <AnimatePresence>
                  {useGpu && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden mt-1"
                    >
                      <div
                        className={`p-2.5 rounded-xl text-[9px] font-medium leading-relaxed flex items-start gap-2 border ${
                          isDarkMode ? "bg-amber-500/10 border-amber-500/20 text-amber-300" : "bg-amber-50 border-amber-200 text-amber-700"
                        }`}
                      >
                        <Icon name="info" className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" stroke={2.5} />
                        <p>
                          <strong>GPU Accuracy Note:</strong> Hardware encoding uses constrained VBR instead of two-pass rate control. Turn Hybrid Engine off for stricter target sizes.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className={`h-px w-full mt-1 ${isDarkMode ? "bg-[#8AA282]/12" : "bg-[#E6E2D8]"}`} />

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={isProcessing ? stopJob : startJob}
          className={`w-full py-4 mt-auto rounded-2xl text-[10px] font-black uppercase tracking-[0.3em] transition-all shadow-xl flex items-center justify-center gap-3 border ${
            isProcessing
              ? isDarkMode
                ? "bg-[#1D251E] border-[#8AA282]/15 text-[#8A9485]"
                : "bg-[#EAE7DF] border-[#DCD8CD] text-[#787F73]"
              : "bg-gradient-to-r from-studio-forest to-studio-olive border-studio-forest/40 text-[#FAF9F5] shadow-[0_12px_28px_rgba(66,79,60,0.28)]"
          }`}
        >
          <div className={`w-1.5 h-1.5 rounded-full ${isProcessing ? "bg-[#C28D38] animate-pulse" : "bg-[#FAF9F5]"}`} />
          <div className="flex flex-col items-center text-center">
            <span className="text-[10px] font-black">
              {isProcessing ? `STOP (${Math.round(progress)}%)` : "START COMPRESS"}
            </span>
            {isProcessing && timeLeft && (
              <span className="text-[8px] opacity-60 font-bold mt-0.5 whitespace-nowrap">{timeLeft} REMAINING</span>
            )}
          </div>
        </motion.button>
      </div>
    </motion.div>
  );
});

SettingsDeck.displayName = "SettingsDeck";

export default SettingsDeck;
