import test from 'node:test';
import assert from 'node:assert/strict';
import { dedupeUrls, extractFontUrlsFromCss } from './offlineCacheManager';

test('extractFontUrlsFromCss extracts unique woff2 font URLs from Google Fonts CSS', () => {
  const sampleCss = `
    @font-face {
      font-family: 'IBM Plex Sans Arabic';
      src: url(https://fonts.gstatic.com/s/ibmplexsansarabic/v12/abc123.woff2) format('woff2');
    }
    @font-face {
      font-family: 'IBM Plex Sans Arabic';
      src: url("https://fonts.gstatic.com/s/ibmplexsansarabic/v12/def456.woff2") format('woff2');
    }
    @font-face {
      font-family: 'IBM Plex Sans Arabic';
      src: url('https://fonts.gstatic.com/s/ibmplexsansarabic/v12/abc123.woff2') format('woff2');
    }
  `;

  assert.deepEqual(extractFontUrlsFromCss(sampleCss), [
    'https://fonts.gstatic.com/s/ibmplexsansarabic/v12/abc123.woff2',
    'https://fonts.gstatic.com/s/ibmplexsansarabic/v12/def456.woff2',
  ]);
  assert.deepEqual(extractFontUrlsFromCss(''), []);
});

test('dedupeUrls normalizes relative paths against origin and removes duplicates', () => {
  const urls = [
    '/icon.svg',
    'https://example.com/icon.svg',
    ' /pwa-192x192.png ',
    '/pwa-192x192.png',
    '',
  ];

  assert.deepEqual(dedupeUrls(urls, 'https://example.com'), [
    'https://example.com/icon.svg',
    'https://example.com/pwa-192x192.png',
  ]);
});
