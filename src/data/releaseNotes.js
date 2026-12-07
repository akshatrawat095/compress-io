/**
 * Structured release highlights keyed by SemVer for offline/fresh installer launches
 * when no GitHub release markdown was cached by the updater.
 */
const RUNTIME_PACKAGING_HIGHLIGHTS = [
  {
    icon: 'download',
    title: 'Custom Windows Installer',
    desc: 'Includes custom install path selection, disk space checks, clean rollback on failure, and full Uninstall support.',
  },
  {
    icon: 'cpu',
    title: 'Self-Contained AppImage & ARM64 Builds',
    desc: 'Linux AppImage bundles verified FFmpeg with zsync delta updates alongside Windows (x64 & ARM64), macOS, and Linux packages.',
  },
  {
    icon: 'zap',
    title: 'Cached Verified FFmpeg Runtime',
    desc: 'Downloads SHA-256-verified FFmpeg once on first launch so app installers and updates stay compact.',
  },
  {
    icon: 'sparkles',
    title: 'Background Updater & Explorer Menu',
    desc: 'Stages signed updates quietly in the background and adds Windows Explorer right-click file queuing.',
  },
];

const CURRENT_RELEASE_HIGHLIGHTS = [
  {
    icon: 'zap',
    title: 'Clean Cancellation & CPU Fallback',
    desc: 'Stopping an active job resets queued files without showing an error dialog, and failed GPU encodes fall back automatically to CPU libx265 with even-dimension scaling.',
  },
  {
    icon: 'cpu',
    title: 'Clearer Errors & Code Modularization',
    desc: 'Replaced technical jargon in compression, updater, and engine setup dialogs with plain messages, removed unused components, and modularized the Rust/React pipeline.',
  },
  {
    icon: 'license',
    title: 'UI Cleanup & License Scope',
    desc: 'Removed decorative dots and duplicate links across modals, updated labels for Akshat Rawat and collaborator Ishmeet Singh Sodhi, and clarified proprietary scope across all versions.',
    linkKey: 'ishmeet',
    linkLabel: 'Ishmeet Singh Sodhi',
    socialKey: 'ishmeetX',
    socialLabel: '@IshmeetSingh_1',
  },
];

const V0_1_64_HIGHLIGHTS = [
  {
    icon: 'license',
    title: 'About & License Tab',
    desc: 'Added an in-app About & License view covering proprietary usage terms, third-party notices, and repository links — suggested by collaborator Ishmeet Singh Sodhi.',
    linkKey: 'ishmeet',
    linkLabel: 'Ishmeet Singh Sodhi',
    socialKey: 'ishmeetX',
    socialLabel: '@IshmeetSingh_1',
  },
  {
    icon: 'sparkles',
    title: 'Modal Tabs & Footer Layout',
    desc: 'Updated tab transitions, added Light and Dark theme support for GitHub and License icons, and centered the dashboard footer.',
  },
  {
    icon: 'zap',
    title: 'Package Metadata Updates',
    desc: 'Standardized proprietary copyright and publisher fields across the app and Windows installer manifests.',
  },
];

export const RELEASE_NOTES_BY_VERSION = {
  '0.1.65': {
    badge: 'What\'s New',
    headlineTop: 'Release',
    headlineAccent: 'v0.1.65',
    subtitle:
      'Cancellation fixes, automatic GPU-to-CPU fallback, clearer errors, UI cleanup, and updated license scope.',
    highlights: CURRENT_RELEASE_HIGHLIGHTS,
  },
  '0.1.64': {
    badge: 'v0.1.64',
    headlineTop: 'Release',
    headlineAccent: 'v0.1.64',
    subtitle:
      'In-app proprietary licensing, collaborator attribution, modal styling updates, and package metadata.',
    highlights: V0_1_64_HIGHLIGHTS,
  },
  '0.1.63': {
    badge: 'v0.1.63',
    headlineTop: 'Offline Linux &',
    headlineAccent: 'Multi-Arch Builds',
    subtitle:
      'Self-contained Linux AppImage with zsync delta updates and native Windows, macOS, and Linux packages.',
    highlights: RUNTIME_PACKAGING_HIGHLIGHTS,
  },
  '0.1.62': {
    badge: 'v0.1.62',
    headlineTop: 'Windows Setup &',
    headlineAccent: 'ARM64 Support',
    subtitle:
      'Added native ARM64 builds, smaller update payloads, and a custom Windows installer.',
    highlights: RUNTIME_PACKAGING_HIGHLIGHTS,
  },
  '0.1.61': {
    badge: 'v0.1.61',
    headlineTop: 'Windows Setup &',
    headlineAccent: 'ARM64 Support',
    subtitle:
      'Added native ARM64 builds, smaller update payloads, and a custom Windows installer.',
    highlights: RUNTIME_PACKAGING_HIGHLIGHTS,
  },
  '0.1.60': {
    badge: 'v0.1.60',
    headlineTop: 'FFmpeg Cache &',
    headlineAccent: 'Auto-Updater',
    subtitle:
      'Decoupled first-run FFmpeg download with silent update staging and Explorer shell integration.',
    highlights: RUNTIME_PACKAGING_HIGHLIGHTS,
  },
};

const LATEST_DEFINED_VERSION = '0.1.65';

export function getReleaseNotesForVersion(version) {
  const cleanVer = String(version || LATEST_DEFINED_VERSION).replace(/^v/i, '');
  const entry = RELEASE_NOTES_BY_VERSION[cleanVer];
  if (entry) {
    return entry;
  }
  const fallback = RELEASE_NOTES_BY_VERSION[LATEST_DEFINED_VERSION];
  return {
    ...fallback,
    badge: 'What\'s New',
    headlineAccent: `v${cleanVer}`,
  };
}
