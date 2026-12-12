export const CORE_OFFLINE_URLS: readonly string[] = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

export const GOOGLE_FONT_STYLESHEET_URL =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap';

const CACHE_PREFIX = 'mawaeidi-cache-';
const FALLBACK_CACHE_NAME = 'mawaeidi-cache-runtime';

/**
 * Extracts unique HTTPS font file URLs (e.g. woff2) referenced inside a CSS stylesheet.
 */
export function extractFontUrlsFromCss(cssText: string): string[] {
  if (!cssText) return [];
  const urls: string[] = [];
  const seen = new Set<string>();
  const urlRegex = /url\(\s*['"]?(https:\/\/fonts\.gstatic\.com\/[^'")\s]+)['"]?\s*\)/gi;

  let match: RegExpExecArray | null;
  while ((match = urlRegex.exec(cssText)) !== null) {
    const candidate = match[1];
    if (candidate && !seen.has(candidate)) {
      seen.add(candidate);
      urls.push(candidate);
    }
  }
  return urls;
}

/**
 * Deduplicates and normalizes URLs against an origin while preserving insertion order.
 */
export function dedupeUrls(urls: readonly string[], origin?: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of urls) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const normalized = origin ? new URL(trimmed, origin).href : trimmed;
      if (!seen.has(normalized)) {
        seen.add(normalized);
        result.push(normalized);
      }
    } catch {
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }
  return result;
}

function collectDomAssetUrls(): string[] {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return [];
  }

  const origin = window.location.origin;
  const collected: string[] = [];

  document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((el) => {
    if (el.src && el.src.startsWith(origin)) {
      collected.push(el.src);
    }
  });

  document
    .querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href], link[rel*="icon"][href], link[rel="manifest"][href]')
    .forEach((el) => {
      if (el.href && el.href.startsWith(origin)) {
        collected.push(el.href);
      }
    });

  document.querySelectorAll<HTMLImageElement>('img[src]').forEach((el) => {
    if (el.src && el.src.startsWith(origin)) {
      collected.push(el.src);
    }
  });

  return collected;
}

async function resolveTargetCache(): Promise<Cache | null> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return null;
  }

  const keys = await window.caches.keys();
  const activeKey = keys
    .filter((k) => k.startsWith(CACHE_PREFIX))
    .sort()
    .pop();

  return window.caches.open(activeKey ?? FALLBACK_CACHE_NAME);
}

async function cacheSingleUrl(
  cache: Cache,
  url: string,
  forceRefresh: boolean,
  fetchInit?: RequestInit
): Promise<boolean> {
  try {
    if (!forceRefresh) {
      const existing = await cache.match(url);
      if (existing) {
        return false;
      }
    }

    const response = await fetch(url, {
      cache: forceRefresh ? 'reload' : 'default',
      ...fetchInit,
    });

    if (response && (response.ok || response.type === 'opaque')) {
      await cache.put(url, response.clone());
      return true;
    }
  } catch {
    // Ignore transient network errors for individual assets
  }
  return false;
}

async function cacheGoogleFonts(
  cache: Cache,
  forceRefresh: boolean
): Promise<number> {
  let downloaded = 0;

  try {
    let cssResponse = !forceRefresh
      ? await cache.match(GOOGLE_FONT_STYLESHEET_URL)
      : undefined;

    if (!cssResponse) {
      cssResponse = await fetch(GOOGLE_FONT_STYLESHEET_URL, {
        mode: 'cors',
        cache: forceRefresh ? 'reload' : 'default',
      });
      if (cssResponse && cssResponse.ok) {
        await cache.put(GOOGLE_FONT_STYLESHEET_URL, cssResponse.clone());
        downloaded += 1;
      }
    }

    if (cssResponse && cssResponse.ok) {
      const cssText = await cssResponse.clone().text();
      const fontFileUrls = extractFontUrlsFromCss(cssText);
      const results = await Promise.all(
        fontFileUrls.map((fontUrl) =>
          cacheSingleUrl(cache, fontUrl, forceRefresh, { mode: 'cors' })
        )
      );
      downloaded += results.filter(Boolean).length;
    }
  } catch {
    // Font caching can fail gracefully when offline or blocked
  }

  return downloaded;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }

  try {
    if (typeof navigator.storage.persisted === 'function') {
      const alreadyPersisted = await navigator.storage.persisted();
      if (alreadyPersisted) return true;
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export interface OfflineSyncResult {
  cachedCount: number;
  downloadedCount: number;
  persisted: boolean;
}

/**
 * Ensures all core app shell files, icons, images, manifest assets, and Google Fonts
 * are cached locally in Cache Storage, downloading any missing entries automatically.
 */
export async function ensureOfflineAssetsCached(
  options: { forceRefresh?: boolean; requestPersist?: boolean } = {}
): Promise<OfflineSyncResult> {
  const { forceRefresh = false, requestPersist = false } = options;

  let persisted = false;
  if (requestPersist) {
    persisted = await requestPersistentStorage();
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { cachedCount: 0, downloadedCount: 0, persisted };
  }

  const cache = await resolveTargetCache();
  if (!cache) {
    return { cachedCount: 0, downloadedCount: 0, persisted };
  }

  const origin = window.location.origin;
  const candidateUrls: string[] = [
    ...CORE_OFFLINE_URLS.map((u) => new URL(u, origin).href),
    ...collectDomAssetUrls(),
  ];

  // Also inspect manifest icons dynamically
  try {
    const manifestUrl = new URL('/manifest.webmanifest', origin).href;
    let manifestResp = !forceRefresh ? await cache.match(manifestUrl) : undefined;
    if (!manifestResp) {
      manifestResp = await fetch(manifestUrl, {
        cache: forceRefresh ? 'reload' : 'default',
      });
      if (manifestResp.ok) {
        await cache.put(manifestUrl, manifestResp.clone());
      }
    }
    if (manifestResp && manifestResp.ok) {
      const manifestJson = (await manifestResp.clone().json()) as {
        icons?: { src?: string }[];
      };
      if (Array.isArray(manifestJson.icons)) {
        for (const icon of manifestJson.icons) {
          if (typeof icon.src === 'string' && icon.src.trim()) {
            candidateUrls.push(new URL(icon.src, origin).href);
          }
        }
      }
    }
  } catch {
    // Ignore manifest parse/fetch failures
  }

  const uniqueSameOriginUrls = dedupeUrls(candidateUrls, origin);
  const sameOriginResults = await Promise.all(
    uniqueSameOriginUrls.map((url) => cacheSingleUrl(cache, url, forceRefresh))
  );
  const fontDownloaded = await cacheGoogleFonts(cache, forceRefresh);

  // Also ask the active Service Worker to verify/update its precache & check for SW updates
  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) {
        registration.update().catch(() => {});
        const targetWorker = registration.active || navigator.serviceWorker.controller;
        if (targetWorker) {
          targetWorker.postMessage({
            type: 'SYNC_MISSING_ASSETS',
            forceRefresh,
            extraUrls: uniqueSameOriginUrls,
          });
        }
      }
    }
  } catch {
    // Ignore service worker messaging errors
  }

  const downloadedCount =
    sameOriginResults.filter(Boolean).length + fontDownloaded;

  return {
    cachedCount: uniqueSameOriginUrls.length,
    downloadedCount,
    persisted,
  };
}
