import React, { useEffect } from "react";
import { motion, useTransform, useSpring, useMotionValue } from "framer-motion";

const NOISE_SVG =
  "data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E";

const StudioBackground = React.memo(({
  progress,
  isProcessing,
  isDarkMode,
  mouseX,
  mouseY,
  isDragging,
}) => {
  const mProgress = useMotionValue(progress);

  useEffect(() => {
    mProgress.set(progress);
  }, [progress, mProgress]);

  const springProgress = useSpring(mProgress, { stiffness: 45, damping: 15 });
  const mouseXSpring = useSpring(mouseX || 0, { stiffness: 100, damping: 40 });
  const mouseYSpring = useSpring(mouseY || 0, { stiffness: 100, damping: 40 });

  const parallaxX = useTransform(mouseXSpring, [0, 1920], [-150, 150]);
  const parallaxY = useTransform(mouseYSpring, [0, 1080], [-100, 100]);

  const auraScale = useTransform(springProgress, [0, 100], [1.2, 3.0]);
  const auraOpacity = useTransform(springProgress, [0, 100], [0.55, 0.95]);
  const auraRotate = useTransform(springProgress, [0, 100], [0, 360]);

  const redTransform = useTransform(springProgress, [0, 100], ["0px 0px", "8px -8px"]);
  const blueTransform = useTransform(springProgress, [0, 100], ["0px 0px", "-8px 8px"]);

  const bgBase = isDarkMode ? "#0E130F" : "#F2F0EB";
  const accent1 = "#8AA282";
  const accent2 = "#9DB290";

  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden"
      style={{
        zIndex: -1,
        background: bgBase,
        transition: "background 1s cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      <motion.div
        layout
        initial={false}
        animate={{
          opacity: isProcessing ? [0.1, 0.25, 0.1] : 0.09,
          scale: isProcessing ? [1.0, 1.08, 1.0] : 1,
          backgroundSize: "60px 60px",
        }}
        transition={{
          layout: { duration: 0.8, ease: [0.16, 1, 0.3, 1] },
          opacity: { duration: 0.8 },
          backgroundSize: { duration: 0.8 },
        }}
        className="absolute inset-0 z-0"
        style={{
          backgroundImage: isDarkMode
            ? "radial-gradient(circle at 1.5px 1.5px, rgba(178,172,136,0.14) 1.5px, transparent 0)"
            : "radial-gradient(circle at 1.5px 1.5px, rgba(66,79,60,0.14) 1.5px, transparent 0)",
        }}
      />

      <motion.div
        className="absolute inset-0 flex items-center justify-center scale-110"
        style={{
          rotate: auraRotate,
          x: parallaxX,
          y: parallaxY,
        }}
      >
        <motion.div
          className="absolute rounded-full"
          style={{
            width: "85vw",
            height: "85vw",
            background: "radial-gradient(circle, #B2AC8855 0%, transparent 60%)",
            filter: "blur(100px)",
            scale: auraScale,
            opacity: isProcessing ? 0.42 : 0,
            x: redTransform,
            mixBlendMode: isDarkMode ? "screen" : "normal",
            willChange: "transform, opacity",
          }}
        />

        <motion.div
          animate={{
            x: isProcessing ? [0, 40, -40, 0] : [0, 60, 0],
            y: isProcessing ? [0, -20, 20, 0] : [0, -40, 0],
          }}
          transition={{
            duration: isProcessing ? 2.5 : 20,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="absolute rounded-full"
          style={{
            width: "80vw",
            height: "80vw",
            background: isDarkMode
              ? `radial-gradient(circle, ${accent1}66 0%, #424F3C44 45%, transparent 72%)`
              : `radial-gradient(circle, ${accent1}55 0%, ${accent2}44 42%, transparent 72%)`,
            filter: "blur(95px)",
            scale: auraScale,
            opacity: auraOpacity,
            willChange: "transform, opacity",
          }}
        />

        <motion.div
          className="absolute rounded-full"
          style={{
            width: "85vw",
            height: "85vw",
            background: "radial-gradient(circle, #666B5450 0%, transparent 60%)",
            filter: "blur(100px)",
            scale: auraScale,
            opacity: isProcessing ? 0.38 : 0,
            x: blueTransform,
            mixBlendMode: isDarkMode ? "screen" : "normal",
            willChange: "transform, opacity",
          }}
        />
      </motion.div>

      <motion.div
        animate={{
          scale: isDragging ? 1.8 : 0,
          opacity: isDragging ? 0.8 : 0,
        }}
        transition={{ type: "spring", stiffness: 100, damping: 15 }}
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
      >
        <div
          className={`w-[80vw] h-[80vw] rounded-full blur-[140px] transition-colors duration-700 ${
            isDarkMode ? "bg-studio-sage/35" : "bg-studio-moss/25"
          }`}
        />
      </motion.div>

      <motion.div
        animate={{ opacity: isDragging ? 0.6 : 0 }}
        className="absolute inset-0 z-10 pointer-events-none"
        style={{
          background: useTransform(
            [mouseX, mouseY],
            ([x, y]) => `radial-gradient(400px circle at ${x}px ${y}px, rgba(138,162,130,0.18), transparent 80%)`,
          ),
        }}
      />

      <motion.div
        animate={{
          x: [0, 10, -10, 0],
          y: [0, -8, 8, 0],
        }}
        transition={{ duration: 0.15, repeat: Infinity, ease: "linear" }}
        className="absolute inset-[-10%] opacity-[0.14] pointer-events-none mix-blend-overlay"
        style={{
          backgroundImage: `url("${NOISE_SVG}")`,
          backgroundSize: "200px 200px",
          filter: "brightness(0.9) contrast(1.8)",
          zIndex: 1,
        }}
      />
    </div>
  );
});

StudioBackground.displayName = "StudioBackground";

export default StudioBackground;
