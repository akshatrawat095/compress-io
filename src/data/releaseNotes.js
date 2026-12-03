/**
 * Structured post-install / post-update highlights keyed by application SemVer.
 * Used when the app launches cleanly from an installer build or when no GitHub
 * Markdown release body was cached by the in-app updater.
 */
const STUDIO_ARCH_HIGHLIGHTS = [
  {
    icon: 'download',
    title: 'Custom Frameless Windows Installer',
    desc: 'Next-gen WebView2 setup with custom folder picker, live disk space check, atomic rollback, UAC elevation, and clean Uninstall.',
  },
  {
    icon: 'cpu',
    title: 'Self-Contained AppImage & Multi-Arch ARM64',
    desc: 'Linux AppImage packages verified FFmpeg offline with zsync delta updates alongside native Windows (x64 & ARM64), macOS, and Linux builds.',
  },
  {
    icon: 'zap',
    title: 'Offline-Ready Verified Engine Cache',
    desc: 'Downloads SHA-256-verified FFmpeg once on lightweight builds without locking startup when offline, keeping updates ~87% smaller.',
  },
  {
    icon: 'sparkles',
    title: 'Quiet Auto-Updater & Explorer Integration',
    desc: 'Silent background staging with header pill, post-install What\'s New notes, and Windows Explorer right-click queuing.',
  },
];

const CURRENT_RELEASE_HIGHLIGHTS = [
  {
    icon: 'license',
    title: 'In-App License & Collaborator Attribution',
    desc: 'Added a built-in About & License view with proprietary usage terms and official GitHub links — shaped by collaborator Ishmeet Singh Sodhi\'s in-app licensing idea.',
    linkKey: 'ishmeet',
    linkLabel: 'Ishmeet Singh Sodhi',
    socialKey: 'ishmeetX',
    socialLabel: '@IshmeetSingh_1',
  },
  {
    icon: 'sparkles',
    title: 'Smooth Transitions & Botanical UI Polish',
    desc: 'Refined tab switching with spring-driven pill motion, theme-aware GitHub and License vector icons, and a clean centered dashboard footer.',
  },
  {
    icon: 'zap',
    title: 'Under-the-Hood Optimizations & Fixes',
    desc: 'Tightened proprietary package metadata, refreshed documentation and release automation, and tuned general responsiveness and bug fixes.',
  },
];

export const RELEASE_NOTES_BY_VERSION = {
  '0.1.64': {
    badge: 'Release v0.1.64',
    headlineTop: 'Refined Studio.',
    headlineAccent: 'Every Detail Tuned.',
    subtitle:
      'In-app proprietary licensing, collaborator attribution, fluid transitions, and core stability optimizations.',
    highlights: CURRENT_RELEASE_HIGHLIGHTS,
  },
  '0.1.63': {
    badge: 'Release v0.1.63',
    headlineTop: 'Offline Ready.',
    headlineAccent: 'Everywhere You Build.',
    subtitle:
      'Self-contained offline Linux AppImage with zsync updates, graceful offline startup, and native multi-arch performance.',
    highlights: STUDIO_ARCH_HIGHLIGHTS,
  },
  '0.1.62': {
    badge: 'Release v0.1.62',
    headlineTop: 'Next-Gen',
    headlineAccent: 'Studio Architecture.',
    subtitle:
      'Engineered for native ARM64 & x64 speed, ~87% smaller updates, and a custom zero-bloat Windows setup.',
    highlights: STUDIO_ARCH_HIGHLIGHTS,
  },
  '0.1.61': {
    badge: 'Release v0.1.61',
    headlineTop: 'Next-Gen',
    headlineAccent: 'Studio Architecture.',
    subtitle:
      'Engineered for native ARM64 & x64 speed, ~87% smaller updates, and a custom zero-bloat Windows setup.',
    highlights: STUDIO_ARCH_HIGHLIGHTS,
  },
  '0.1.60': {
    badge: 'Release v0.1.60',
    headlineTop: 'Next-Gen',
    headlineAccent: 'Studio Architecture.',
    subtitle:
      'Engineered for fast offline setup, lightweight silent updates, and seamless Windows shell integration.',
    highlights: STUDIO_ARCH_HIGHLIGHTS,
  },
};

const LATEST_DEFINED_VERSION = '0.1.64';

/**
 * Returns release notes metadata for the requested version, falling back cleanly
 * with the live version tag if a newer version has not added custom cards yet.
 */
export function getReleaseNotesForVersion(version) {
  const cleanVer = String(version || LATEST_DEFINED_VERSION).replace(/^v/i, '');
  const entry = RELEASE_NOTES_BY_VERSION[cleanVer];
  if (entry) {
    return entry;
  }
  const fallback = RELEASE_NOTES_BY_VERSION[LATEST_DEFINED_VERSION];
  return {
    ...fallback,
    badge: `Release v${cleanVer}`,
  };
}
