import { open as shellOpen } from '@tauri-apps/plugin-shell';

/**
 * Frozen allowlist of official Compress I/O external destinations so UI links
 * never construct or forward arbitrary URLs to the system shell.
 */
export const OFFICIAL_URLS = Object.freeze({
  repo: 'https://github.com/akshatrawat095/compress-io',
  releases: 'https://github.com/akshatrawat095/compress-io/releases',
  issues: 'https://github.com/akshatrawat095/compress-io/issues',
  license: 'https://github.com/akshatrawat095/compress-io/blob/main/LICENSE',
  author: 'https://github.com/akshatrawat095',
  ishmeet: 'https://github.com/ISHMEETSINGHSODHI',
  ishmeetX: 'https://x.com/IshmeetSingh_1',
});

/**
 * Matches an external href strictly against the allowlisted official URLs.
 */
export function resolveOfficialLinkKey(href) {
  if (typeof href !== 'string') return null;
  const normalized = href.trim().replace(/\/+$/, '');
  for (const [key, url] of Object.entries(OFFICIAL_URLS)) {
    if (normalized === url) {
      return key;
    }
  }
  return null;
}

/**
 * Opens an allowlisted official project URL in the user's default browser via
 * Tauri's shell plugin when running natively, falling back cleanly in browser dev.
 */
export async function openOfficialLink(key) {
  const target = Object.hasOwn(OFFICIAL_URLS, key) ? OFFICIAL_URLS[key] : null;
  if (!target) return;

  if (typeof window !== 'undefined' && window.__TAURI_INTERNALS__) {
    try {
      await shellOpen(target);
      return;
    } catch {
      // Fall through to browser open if shell command fails
    }
  }
  if (typeof window !== 'undefined') {
    window.open(target, '_blank', 'noopener,noreferrer');
  }
}
