import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
} from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Icon from './Icon';
import { buildMarkdownComponents } from './markdownComponents';
import { getReleaseNotesForVersion } from '../data/releaseNotes';
import { openOfficialLink } from '../utils/externalLinks';

const OFFICIAL_BUTTONS = [
  { key: 'repo', label: 'GitHub', leadIcon: 'github' },
  { key: 'releases', label: 'Releases' },
  { key: 'issues', label: 'Report Issue' },
];

const MODAL_TABS = [
  { id: 'notes', label: "What's New" },
  { id: 'about', label: 'About & License' },
];

const tabPanelVariants = {
  enter: (direction) => ({
    opacity: 0,
    x: direction >= 0 ? 18 : -18,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
  },
  exit: (direction) => ({
    opacity: 0,
    x: direction >= 0 ? -18 : 18,
    transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
  }),
};

function AboutLicenseContent({ version, isDarkMode, cardClass }) {
  const pillBase = isDarkMode
    ? 'bg-white/[0.05] border-white/10 text-[#DCD9CF] hover:bg-studio-sage/20 hover:border-studio-sage/35 hover:text-studio-moss'
    : 'bg-[#FAF9F5] border-[#DFDCD2] text-[#394135] hover:bg-[#EAEFE6] hover:border-studio-olive/35 hover:text-studio-forest';

  return (
    <div className="flex flex-col gap-2 flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1 text-left">
      <div className={`p-3 rounded-2xl border ${cardClass}`}>
        <div className="flex items-start justify-between gap-2 mb-1">
          <div className="flex flex-col gap-1 min-w-0">
            <p className={`text-xs font-black tracking-wide ${isDarkMode ? 'text-[#F2F0EB]' : 'text-[#232921]'}`}>
              Compress I/O <span className="font-mono text-[10px] opacity-75">v{version}</span>
            </p>
            <div className={`flex flex-wrap items-center gap-1.5 text-[11px] leading-snug ${isDarkMode ? 'text-[#BFC6BA]' : 'text-[#555C50]'}`}>
              <span className="whitespace-nowrap">
                Author: <strong className={isDarkMode ? 'text-[#F2F0EB]' : 'text-[#232921]'}>Akshat Rawat</strong>
              </span>
              <button
                type="button"
                onClick={() => openOfficialLink('author')}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold transition-colors cursor-pointer ${pillBase}`}
              >
                <Icon name="github" className="w-3 h-3" />
                <span>GitHub</span>
              </button>
            </div>
            <div className={`flex flex-wrap items-center gap-1.5 text-[11px] leading-snug ${isDarkMode ? 'text-[#BFC6BA]' : 'text-[#555C50]'}`}>
              <span className="whitespace-nowrap">
                Collaborator: <strong className={isDarkMode ? 'text-[#F2F0EB]' : 'text-[#232921]'}>Ishmeet Singh Sodhi</strong>
              </span>
              <button
                type="button"
                onClick={() => openOfficialLink('ishmeet')}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[9.5px] font-bold transition-colors cursor-pointer ${pillBase}`}
              >
                <Icon name="github" className="w-3 h-3" />
                <span>GitHub</span>
              </button>
              <button
                type="button"
                onClick={() => openOfficialLink('ishmeetX')}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[9.5px] font-bold transition-colors cursor-pointer ${pillBase}`}
              >
                <Icon name="xSocial" className="w-3.5 h-3.5" />
                <span>@IshmeetSingh_1</span>
              </button>
            </div>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-wider flex-none ${
              isDarkMode
                ? 'bg-studio-sage/15 border-studio-sage/30 text-studio-moss'
                : 'bg-studio-sage/12 border-studio-olive/25 text-studio-forest'
            }`}
          >
            Proprietary
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 mt-2">
          {OFFICIAL_BUTTONS.map(({ key, label, leadIcon }) => (
            <button
              key={key}
              type="button"
              onClick={() => openOfficialLink(key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-colors cursor-pointer ${pillBase}`}
            >
              {leadIcon && <Icon name={leadIcon} className="w-3 h-3" />}
              <span>{label}</span>
              <Icon name="externalLink" className="w-3 h-3 opacity-80" stroke={2.1} />
            </button>
          ))}
        </div>
      </div>

      <div className={`p-3 rounded-2xl border ${cardClass}`}>
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-1.5">
            <Icon name="license" className={`w-3.5 h-3.5 ${isDarkMode ? 'text-studio-moss' : 'text-studio-forest'}`} />
            <h3 className={`text-[11px] font-bold tracking-wide ${isDarkMode ? 'text-[#F2F0EB]' : 'text-[#232921]'}`}>
              Copyright &amp; Closed-Source License
            </h3>
          </div>
          <button
            type="button"
            onClick={() => openOfficialLink('license')}
            className={`inline-flex items-center gap-1 text-[10px] font-bold cursor-pointer ${
              isDarkMode ? 'text-studio-moss hover:underline' : 'text-studio-forest hover:underline'
            }`}
          >
            <span>Full LICENSE</span>
            <Icon name="externalLink" className="w-2.5 h-2.5" stroke={2.2} />
          </button>
        </div>
        <p className={`text-[11px] leading-relaxed ${isDarkMode ? 'text-[#BFC6BA]' : 'text-[#555C50]'}`}>
          Copyright (c) 2026 Akshat Rawat. All Rights Reserved. Compress I/O is strictly proprietary software (not open source). Official releases are licensed solely for personal, non-commercial end-user use; copying, modifying, mirroring, reverse-engineering, or redistributing source or binaries without written permission is prohibited.
        </p>
      </div>

      <div className={`p-3 rounded-2xl border ${cardClass}`}>
        <p className={`text-[10px] leading-relaxed ${isDarkMode ? 'text-[#9DA498]' : 'text-[#5C6357]'}`}>
          <strong className={isDarkMode ? 'text-[#DCD9CF]' : 'text-[#394135]'}>Third-Party Media Engines:</strong> Compress I/O invokes separate local FFmpeg executables (governed by GPL/LGPL) alongside Tauri v2, Rust, and React libraries under their respective upstream licenses.
        </p>
      </div>
    </div>
  );
}

export default function ReleaseNotesModal({
  isOpen,
  version,
  markdownBody = '',
  initialTab = 'notes',
  onDismiss,
  isDarkMode,
}) {
  const [[activeTab, tabDirection], setTabState] = useState([initialTab, 0]);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const cardRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setTabState([initialTab, 0]);
    }
  }, [isOpen, initialTab]);

  function selectTab(nextTab) {
    const nextIdx = MODAL_TABS.findIndex((tab) => tab.id === nextTab);
    const prevIdx = MODAL_TABS.findIndex((tab) => tab.id === activeTab);
    if (nextIdx === -1 || nextIdx === prevIdx) return;
    setTabState([nextTab, nextIdx > prevIdx ? 1 : -1]);
  }

  function handleMouseMove(event) {
    if (!cardRef.current) return;
    const { left, top } = cardRef.current.getBoundingClientRect();
    mouseX.set(event.clientX - left);
    mouseY.set(event.clientY - top);
  }

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        onDismiss?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onDismiss]);

  const springX = useSpring(mouseX, { stiffness: 500, damping: 50 });
  const springY = useSpring(mouseY, { stiffness: 500, damping: 50 });

  const spotlightColor = isDarkMode ? 'rgba(138, 162, 130, 0.15)' : 'rgba(102, 107, 84, 0.08)';
  const spotlightGlow = useMotionTemplate`radial-gradient(400px circle at ${springX}px ${springY}px, ${spotlightColor}, transparent 80%)`;
  const borderGlow = useMotionTemplate`radial-gradient(200px circle at ${springX}px ${springY}px, rgba(138, 162, 130, 0.4), transparent 80%)`;

  const releaseData = useMemo(() => getReleaseNotesForVersion(version), [version]);

  const mdComponents = useMemo(() => buildMarkdownComponents(isDarkMode), [isDarkMode]);

  const overlayVariants = {
    hidden: { opacity: 0, backdropFilter: 'blur(0px)' },
    visible: {
      opacity: 1,
      backdropFilter: 'blur(20px)',
      transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
    },
    exit: { opacity: 0, backdropFilter: 'blur(0px)', transition: { duration: 0.3 } },
  };

  const modalVariants = {
    hidden: { opacity: 0, scale: 0.9, y: 24, filter: 'blur(14px)' },
    visible: {
      opacity: 1,
      scale: 1,
      y: 0,
      filter: 'blur(0px)',
      transition: {
        type: 'spring',
        stiffness: 310,
        damping: 26,
      },
    },
    exit: { opacity: 0, scale: 0.95, y: -12, filter: 'blur(8px)', transition: { duration: 0.25 } },
  };

  const hasMarkdown = Boolean(markdownBody && markdownBody.trim().length > 0);
  const surfaceCardClass = isDarkMode
    ? 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07]'
    : 'bg-[#F2F0EB]/85 border-[#E2DFD5] hover:bg-[#EAE7DF]/90';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          variants={overlayVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onDismiss}
          className={`fixed inset-0 z-[52000] flex items-center justify-center p-4 ${
            isDarkMode ? 'bg-[#0E130F]/82' : 'bg-[#1D241C]/42'
          }`}
          style={{ perspective: 1200 }}
        >
          <motion.div
            ref={cardRef}
            variants={modalVariants}
            onMouseMove={handleMouseMove}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-lg overflow-hidden rounded-[2rem] border shadow-2xl p-6 sm:p-7 flex flex-col gap-5 ${
              isDarkMode
                ? 'bg-studio-obsidian/95 border-[#8AA282]/20 shadow-[0_0_80px_rgba(138,162,130,0.14)]'
                : 'bg-[#FAF9F5]/95 border-[#E2DFD5] shadow-[0_0_80px_rgba(66,79,60,0.12)]'
            }`}
          >
            <motion.div className="pointer-events-none absolute inset-0 z-0" style={{ background: spotlightGlow }} />
            <motion.div className="pointer-events-none absolute inset-0 z-0 opacity-50" style={{ borderImage: borderGlow }} />

            <div className="relative z-10 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <LayoutGroup id="release-modal-tabs">
                  <div
                    className={`inline-flex items-center p-1 rounded-full border ${
                      isDarkMode ? 'bg-white/[0.04] border-white/10' : 'bg-[#F2F0EB] border-[#DFDCD2]'
                    }`}
                  >
                    {MODAL_TABS.map((tab) => {
                      const selected = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => selectTab(tab.id)}
                          className={`relative px-3 py-1 rounded-full text-[10px] font-black tracking-[0.12em] uppercase transition-colors cursor-pointer ${
                            selected
                              ? (isDarkMode ? 'text-studio-moss' : 'text-[#FAF9F5]')
                              : (isDarkMode ? 'text-[#9DA498] hover:text-[#F2F0EB]' : 'text-[#555C50] hover:text-[#232921]')
                          }`}
                        >
                          {selected && (
                            <motion.span
                              layoutId="releaseModalActiveTab"
                              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                              className={`absolute inset-0 rounded-full ${
                                isDarkMode
                                  ? 'bg-studio-sage/25 border border-studio-sage/35'
                                  : 'bg-studio-forest shadow-sm'
                              }`}
                            />
                          )}
                          <span className="relative z-10">{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>

                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Close modal"
                  className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                    isDarkMode
                      ? 'bg-white/5 border-white/10 text-studio-lichen hover:bg-white/10 hover:text-[#F2F0EB]'
                      : 'bg-[#F2F0EB] border-[#DFDCD2] text-[#555C50] hover:bg-[#EAE7DF] hover:text-[#232921]'
                  }`}
                >
                  <Icon name="x" className="w-3.5 h-3.5" stroke={2.2} />
                </button>
              </div>

              <div className="relative h-[386px] overflow-hidden">
                <AnimatePresence mode="wait" custom={tabDirection} initial={false}>
                  {activeTab === 'notes' ? (
                    <motion.div
                      key="notes"
                      custom={tabDirection}
                      variants={tabPanelVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      className="h-full flex flex-col gap-4 will-change-transform"
                    >
                      <div className="flex flex-col gap-1.5 items-center text-center flex-none">
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[9px] font-black tracking-[0.16em] uppercase mb-0.5 ${
                            isDarkMode
                              ? 'bg-studio-sage/15 border-studio-sage/30 text-studio-moss'
                              : 'bg-studio-sage/12 border-studio-olive/25 text-studio-forest'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-studio-sage" />
                          {releaseData.badge}
                        </div>
                        <h2
                          className={`text-3xl font-black tracking-tight ${isDarkMode ? 'text-[#F2F0EB]' : 'text-[#232921]'}`}
                          style={{ fontFamily: "'Outfit', sans-serif" }}
                        >
                          {releaseData.headlineTop}{' '}
                          <span className="text-transparent bg-clip-text bg-gradient-to-r from-studio-forest to-studio-sage">
                            {releaseData.headlineAccent}
                          </span>
                        </h2>
                        <p className={`text-xs max-w-sm leading-relaxed ${isDarkMode ? 'text-[#BFC6BA]' : 'text-[#555C50]'}`}>
                          {releaseData.subtitle}
                        </p>
                      </div>

                      {hasMarkdown ? (
                        <div
                          className={`w-full flex-1 min-h-0 text-left rounded-2xl text-xs overflow-y-auto custom-scrollbar p-4 border font-normal ${
                            isDarkMode
                              ? 'bg-white/[0.03] border-white/10 text-[#DCD9CF]'
                              : 'bg-[#F2F0EB]/85 border-[#DFDCD2] text-[#394135]'
                          }`}
                        >
                          <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
                            {markdownBody}
                          </ReactMarkdown>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
                          {releaseData.highlights.map((feat) => (
                            <div
                              key={feat.title}
                              className={`flex items-start gap-3.5 p-3.5 rounded-2xl border transition-colors ${surfaceCardClass}`}
                            >
                              <div
                                className={`mt-0.5 flex-none flex items-center justify-center w-8 h-8 rounded-xl ${
                                  isDarkMode
                                    ? 'bg-studio-sage/20 text-studio-moss'
                                    : 'bg-[#FAF9F5] border border-[#DFDCD2] shadow-sm text-studio-forest'
                                }`}
                              >
                                <Icon name={feat.icon} className="w-4 h-4" />
                              </div>
                              <div className="flex flex-col gap-0.5 text-left">
                                <h3 className={`text-[12px] font-bold tracking-wide ${isDarkMode ? 'text-[#F2F0EB]' : 'text-[#232921]'}`}>
                                  {feat.title}
                                </h3>
                                <p className={`text-[11px] leading-relaxed ${isDarkMode ? 'text-[#BFC6BA]' : 'text-[#555C50]'}`}>
                                  {feat.desc}
                                </p>
                                {feat.linkKey && feat.linkLabel && (
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openOfficialLink(feat.linkKey)}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors cursor-pointer ${
                                        isDarkMode
                                          ? 'bg-white/[0.05] border-white/10 text-studio-moss hover:bg-studio-sage/20'
                                          : 'bg-[#FAF9F5] border-[#DFDCD2] text-studio-forest hover:bg-[#EAEFE6]'
                                      }`}
                                    >
                                      <Icon name="github" className="w-3 h-3" />
                                      <span>{feat.linkLabel}</span>
                                      <Icon name="externalLink" className="w-2.5 h-2.5 opacity-75" stroke={2.1} />
                                    </button>
                                    {feat.socialKey && feat.socialLabel && (
                                      <button
                                        type="button"
                                        onClick={() => openOfficialLink(feat.socialKey)}
                                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors cursor-pointer ${
                                          isDarkMode
                                            ? 'bg-white/[0.05] border-white/10 text-[#DCD9CF] hover:bg-studio-sage/20 hover:text-studio-moss'
                                            : 'bg-[#FAF9F5] border-[#DFDCD2] text-[#394135] hover:bg-[#EAEFE6] hover:text-studio-forest'
                                        }`}
                                      >
                                        <Icon name="xSocial" className="w-3.5 h-3.5" />
                                        <span>{feat.socialLabel}</span>
                                        <Icon name="externalLink" className="w-2.5 h-2.5 opacity-75" stroke={2.1} />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="about"
                      custom={tabDirection}
                      variants={tabPanelVariants}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      className="h-full flex flex-col gap-4 will-change-transform"
                    >
                      <div className="flex flex-col gap-1.5 items-center text-center flex-none">
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[9px] font-black tracking-[0.16em] uppercase mb-0.5 ${
                            isDarkMode
                              ? 'bg-studio-sage/15 border-studio-sage/30 text-studio-moss'
                              : 'bg-studio-sage/12 border-studio-olive/25 text-studio-forest'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-studio-sage" />
                          PROPRIETARY · ALL RIGHTS RESERVED
                        </div>
                        <h2
                          className={`text-3xl font-black tracking-tight ${isDarkMode ? 'text-[#F2F0EB]' : 'text-[#232921]'}`}
                          style={{ fontFamily: "'Outfit', sans-serif" }}
                        >
                          About &amp;{' '}
                          <span className="text-transparent bg-clip-text bg-gradient-to-r from-studio-forest to-studio-sage">
                            License
                          </span>
                        </h2>
                        <p className={`text-xs max-w-sm leading-relaxed ${isDarkMode ? 'text-[#BFC6BA]' : 'text-[#555C50]'}`}>
                          Official repository links, proprietary license terms, and third-party engine notices.
                        </p>
                      </div>

                      <AboutLicenseContent
                        version={version}
                        isDarkMode={isDarkMode}
                        cardClass={surfaceCardClass}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={onDismiss}
                  className="relative overflow-hidden group w-full py-3 rounded-xl bg-studio-forest text-[#FAF9F5] font-black text-xs uppercase tracking-widest shadow-lg shadow-studio-forest/25 transition-all hover:bg-studio-olive active:scale-[0.98] cursor-pointer"
                >
                  <span className="relative z-10">{activeTab === 'notes' ? 'Experience It Now' : 'Close'}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
