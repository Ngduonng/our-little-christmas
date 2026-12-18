import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fitImageDimensions,
  isValidImageDataUrl,
  validateImageFileForUpload,
} from './imageCompression';

test('fitImageDimensions preserves aspect ratio and caps longest edge', () => {
  assert.deepEqual(fitImageDimensions(800, 600, 960), { width: 800, height: 600 });
  assert.deepEqual(fitImageDimensions(2000, 1000, 960), { width: 960, height: 480 });
  assert.deepEqual(fitImageDimensions(1200, 2400, 360), { width: 180, height: 360 });
  assert.deepEqual(fitImageDimensions(0, 0, 960), { width: 1, height: 1 });
});

test('isValidImageDataUrl accepts jpeg/png/webp data URLs within size limit and rejects unsafe formats', () => {
  assert.equal(isValidImageDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
  assert.equal(isValidImageDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isValidImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isValidImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidImageDataUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageDataUrl('data:image/webp;base64,' + 'A'.repeat(460_000)), false);
});

test('validateImageFileForUpload checks MIME type and file size limits', () => {
  assert.equal(validateImageFileForUpload({ type: 'image/jpeg', size: 1024 * 500 }), null);
  assert.equal(validateImageFileForUpload({ type: 'image/webp', size: 1024 * 200 }), null);
  assert.ok(validateImageFileForUpload({ type: 'image/gif', size: 1024 }));
  assert.ok(validateImageFileForUpload({ type: 'image/png', size: 0 }));
  assert.ok(validateImageFileForUpload({ type: 'image/jpeg', size: 12 * 1024 * 1024 }));
});
