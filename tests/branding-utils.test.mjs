import assert from 'node:assert/strict';
import test from 'node:test';

import { getCollegeFaviconAsset } from '../src/lib/brandingUtils.ts';

test('resolves the saved PNG, JPEG and WebP college logos for the browser favicon', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const jpeg = 'data:image/jpeg;base64,/9j/2Q==';
  const webp = 'data:image/webp;base64,UklGRg==';

  assert.deepEqual(getCollegeFaviconAsset(png), { src: png, type: 'image/png' });
  assert.deepEqual(getCollegeFaviconAsset(jpeg), { src: jpeg, type: 'image/jpeg' });
  assert.deepEqual(getCollegeFaviconAsset(webp), { src: webp, type: 'image/webp' });
});

test('rejects external URLs, SVGs, malformed data and non-string logo values', () => {
  assert.equal(getCollegeFaviconAsset('https://example.com/logo.png'), null);
  assert.equal(getCollegeFaviconAsset('<svg></svg>'), null);
  assert.equal(getCollegeFaviconAsset('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(getCollegeFaviconAsset('data:image/png;base64,not valid!'), null);
  assert.equal(getCollegeFaviconAsset(null), null);
  assert.equal(getCollegeFaviconAsset(undefined), null);
  assert.equal(getCollegeFaviconAsset(42), null);
});
