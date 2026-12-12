const CACHE_NAME = 'mawaeidi-cache-__CACHE_VERSION__';
const PRECACHE_URLS = __PRECACHE_MANIFEST__;

const SHELL_FALLBACK = '/index.html';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];
const GOOGLE_FONT_CSS_URL =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap';

function collectAllUrls(extraUrls = []) {
  const combined = [
    ...(Array.isArray(PRECACHE_URLS) ? PRECACHE_URLS : []),
    ...CORE_ASSETS,
    ...(Array.isArray(extraUrls) ? extraUrls : []),
  ];
  return Array.from(new Set(combined.filter((u) => typeof u === 'string' && u.length > 0)));
}

function extractFontUrls(cssText) {
  if (!cssText) return [];
  const matches = [];
  const regex = /url\(\s*['"]?(https:\/\/fonts\.gstatic\.com\/[^'")\s]+)['"]?\s*\)/gi;
  let m;
  while ((m = regex.exec(cssText)) !== null) {
    if (m[1]) matches.push(m[1]);
  }
  return Array.from(new Set(matches));
}

async function syncAssetsToCache(extraUrls = [], forceRefresh = false) {
  const cache = await caches.open(CACHE_NAME);
  const urls = collectAllUrls(extraUrls);

  await Promise.allSettled(
    urls.map(async (url) => {
      if (!forceRefresh) {
        const existing = await cache.match(url);
        if (existing) return;
      }
      const response = await fetch(url, {
        cache: forceRefresh ? 'reload' : 'default',
      });
      if (response && response.ok) {
        await cache.put(url, response.clone());
      }
    })
  );

  // Also cache Google Fonts stylesheet and all referenced woff2 font files
  try {
    let cssResponse = !forceRefresh ? await cache.match(GOOGLE_FONT_CSS_URL) : undefined;
    if (!cssResponse) {
      cssResponse = await fetch(GOOGLE_FONT_CSS_URL, {
        mode: 'cors',
        cache: forceRefresh ? 'reload' : 'default',
      });
      if (cssResponse && cssResponse.ok) {
        await cache.put(GOOGLE_FONT_CSS_URL, cssResponse.clone());
      }
    }
    if (cssResponse && cssResponse.ok) {
      const cssText = await cssResponse.clone().text();
      const fontUrls = extractFontUrls(cssText);
      await Promise.allSettled(
        fontUrls.map(async (fontUrl) => {
          if (!forceRefresh) {
            const existingFont = await cache.match(fontUrl);
            if (existingFont) return;
          }
          const fontResp = await fetch(fontUrl, {
            mode: 'cors',
            cache: forceRefresh ? 'reload' : 'default',
          });
          if (fontResp && (fontResp.ok || fontResp.type === 'opaque')) {
            await cache.put(fontUrl, fontResp.clone());
          }
        })
      );
    }
  } catch {
    // Ignore transient font caching failures
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    syncAssetsToCache([], false)
      .catch(() => Promise.resolve())
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('mawaeidi-cache-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SYNC_MISSING_ASSETS') {
    const syncPromise = syncAssetsToCache(
      Array.isArray(data.extraUrls) ? data.extraUrls : [],
      Boolean(data.forceRefresh)
    );
    event.waitUntil(
      syncPromise.finally(() => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ ok: true });
        }
      })
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Skip Vite dev HMR, module transforms, and pre-bundled deps
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/__vite') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // Navigation requests: Network-first with cached app shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const shell = (await caches.match(SHELL_FALLBACK)) || (await caches.match('/'));
          return shell || new Response('Offline', { status: 503, statusText: 'Offline' });
        })
    );
    return;
  }

  // Google Fonts: Cache-first
  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            if (response && (response.ok || response.type === 'opaque')) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => new Response('', { status: 504 }));
      })
    );
    return;
  }

  // Same-origin static assets: Cache-first with background refresh (stale-while-revalidate)
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
