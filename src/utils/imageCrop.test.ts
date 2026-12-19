import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustOffsetForZoom,
  clampCropOffset,
  clampCropZoom,
  computeBaseCoverSize,
  computeCropFrameSize,
  computeSourceCropRect,
  getRotatedDimensions,
  nextRotation,
} from './imageCrop';

test('computeBaseCoverSize ensures image always covers frame with zero empty margins', () => {
  // Wide 16:9 photo inside 4:3 frame (400x300)
  const wide = computeBaseCoverSize(1600, 900, 400, 300);
  assert.ok(wide.height >= 300 - 1e-6);
  assert.ok(wide.width > 400);

  // Tall portrait photo inside 4:3 frame (400x300)
  const tall = computeBaseCoverSize(900, 1600, 400, 300);
  assert.ok(tall.width >= 400 - 1e-6);
  assert.ok(tall.height > 300);

  // Square photo inside 1:1 frame (300x300)
  const sq = computeBaseCoverSize(1000, 1000, 300, 300);
  assert.equal(Math.round(sq.width), 300);
  assert.equal(Math.round(sq.height), 300);
});

test('clampCropOffset strictly bounds pan offsets inside available image overflow', () => {
  // 1600x900 photo in 400x300 frame -> base size 533.33 x 300 -> maxX ~ 66.67, maxY = 0
  const clamped = clampCropOffset({ x: 500, y: 120 }, 1600, 900, 400, 300, 1);
  assert.ok(Math.abs(clamped.x - 66.6667) < 0.01);
  assert.equal(clamped.y, 0);

  const clampedNeg = clampCropOffset({ x: -500, y: -120 }, 1600, 900, 400, 300, 1);
  assert.ok(Math.abs(clampedNeg.x + 66.6667) < 0.01);
  assert.equal(clampedNeg.y, 0);
});

test('computeSourceCropRect maps centered, panned, and zoomed viewports accurately to source pixels', () => {
  // 1600x900 centered in 400x300 (4:3) at zoom=1 -> crops centered 1200x900 (sx=200)
  const centered = computeSourceCropRect(1600, 900, 400, 300, 1, { x: 0, y: 0 });
  assert.deepEqual(centered, { sx: 200, sy: 0, sw: 1200, sh: 900 });

  // Pan image all the way right (+offsetX) -> reveals left edge of photo (sx=0)
  const panLeftEdge = computeSourceCropRect(1600, 900, 400, 300, 1, { x: 200, y: 0 });
  assert.deepEqual(panLeftEdge, { sx: 0, sy: 0, sw: 1200, sh: 900 });

  // Pan image all the way left (-offsetX) -> reveals right edge of photo (sx=400)
  const panRightEdge = computeSourceCropRect(1600, 900, 400, 300, 1, { x: -200, y: 0 });
  assert.deepEqual(panRightEdge, { sx: 400, sy: 0, sw: 1200, sh: 900 });

  // Zoom 2x centered -> halves crop width & height to 600x450 centered at (500, 225)
  const zoomed = computeSourceCropRect(1600, 900, 400, 300, 2, { x: 0, y: 0 });
  assert.deepEqual(zoomed, { sx: 500, sy: 225, sw: 600, sh: 450 });
});

test('adjustOffsetForZoom clamps zoom range and prevents exposed borders when zooming back out', () => {
  assert.equal(clampCropZoom(0.2), 1);
  assert.equal(clampCropZoom(9.9), 3);

  // Start zoomed in 2x and panned to corner, then zoom back to 1x on a square photo
  const result = adjustOffsetForZoom({ x: 150, y: 150 }, 2, 1, 1000, 1000, 300, 300);
  assert.equal(result.zoom, 1);
  assert.deepEqual(result.offset, { x: 0, y: 0 });
});

test('rotation helpers swap dimensions at 90 and 270 degrees and cycle cleanly', () => {
  assert.equal(nextRotation(0), 90);
  assert.equal(nextRotation(90), 180);
  assert.equal(nextRotation(180), 270);
  assert.equal(nextRotation(270), 0);

  assert.deepEqual(getRotatedDimensions(1200, 800, 0), { width: 1200, height: 800 });
  assert.deepEqual(getRotatedDimensions(1200, 800, 90), { width: 800, height: 1200 });
  assert.deepEqual(getRotatedDimensions(1200, 800, 180), { width: 1200, height: 800 });
  assert.deepEqual(getRotatedDimensions(1200, 800, 270), { width: 800, height: 1200 });

  const frame = computeCropFrameSize(480, 320, 4 / 3);
  assert.ok(frame.width <= 480 && frame.height <= 320);
  assert.ok(Math.abs(frame.width / frame.height - 4 / 3) < 0.02);
});
