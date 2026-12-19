export type CropAspectPreset = '4:3' | '1:1' | '4:5' | '16:9';
export type CropShape = 'rect' | 'round';
export type CropRotation = 0 | 90 | 180 | 270;

export interface CropAspectOption {
  id: CropAspectPreset;
  label: string;
  ratio: number;
}

export const CROP_ASPECT_OPTIONS: ReadonlyArray<CropAspectOption> = [
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
];

export const MIN_CROP_ZOOM = 1;
export const MAX_CROP_ZOOM = 3;

export interface Dimensions {
  width: number;
  height: number;
}

export interface CropOffset {
  x: number;
  y: number;
}

export interface SourceCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function getAspectRatioValue(preset: CropAspectPreset): number {
  const found = CROP_ASPECT_OPTIONS.find((item) => item.id === preset);
  return found ? found.ratio : 4 / 3;
}

export function clampCropZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_CROP_ZOOM;
  return Math.min(MAX_CROP_ZOOM, Math.max(MIN_CROP_ZOOM, zoom));
}

export function nextRotation(rotation: CropRotation): CropRotation {
  const next = (rotation + 90) % 360;
  if (next === 90 || next === 180 || next === 270) return next;
  return 0;
}

export function getRotatedDimensions(
  naturalWidth: number,
  naturalHeight: number,
  rotation: CropRotation
): Dimensions {
  const w = Math.max(1, naturalWidth);
  const h = Math.max(1, naturalHeight);
  return rotation === 90 || rotation === 270 ? { width: h, height: w } : { width: w, height: h };
}

/**
 * Computes the largest crop frame dimensions that fit inside a stage box for the given aspect ratio.
 */
export function computeCropFrameSize(
  stageWidth: number,
  stageHeight: number,
  aspectRatio: number
): Dimensions {
  const safeW = Math.max(120, stageWidth);
  const safeH = Math.max(120, stageHeight);
  const safeRatio = aspectRatio > 0 ? aspectRatio : 4 / 3;

  if (safeW / safeH > safeRatio) {
    const height = Math.floor(safeH);
    const width = Math.floor(height * safeRatio);
    return { width, height };
  }
  const width = Math.floor(safeW);
  const height = Math.floor(width / safeRatio);
  return { width, height };
}

/**
 * Computes the rendered image size at zoom=1 so that it completely covers the crop frame (no gaps).
 */
export function computeBaseCoverSize(
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number
): Dimensions {
  const safeImgW = Math.max(1, imageWidth);
  const safeImgH = Math.max(1, imageHeight);
  const safeFrameW = Math.max(1, frameWidth);
  const safeFrameH = Math.max(1, frameHeight);

  const scale = Math.max(safeFrameW / safeImgW, safeFrameH / safeImgH);
  return {
    width: safeImgW * scale,
    height: safeImgH * scale,
  };
}

/**
 * Clamps pan offsets (x, y in stage pixels relative to center) so the image always covers the frame.
 */
export function clampCropOffset(
  offset: CropOffset,
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom: number
): CropOffset {
  const safeZoom = clampCropZoom(zoom);
  const base = computeBaseCoverSize(imageWidth, imageHeight, frameWidth, frameHeight);
  const scaledW = base.width * safeZoom;
  const scaledH = base.height * safeZoom;

  const maxX = Math.max(0, (scaledW - frameWidth) / 2);
  const maxY = Math.max(0, (scaledH - frameHeight) / 2);

  const rawX = Math.min(maxX, Math.max(-maxX, Number.isFinite(offset.x) ? offset.x : 0));
  const rawY = Math.min(maxY, Math.max(-maxY, Number.isFinite(offset.y) ? offset.y : 0));

  return {
    x: rawX === 0 ? 0 : rawX,
    y: rawY === 0 ? 0 : rawY,
  };
}

/**
 * Adjusts pan offset proportionally when zoom changes and re-clamps to keep frame covered.
 */
export function adjustOffsetForZoom(
  currentOffset: CropOffset,
  currentZoom: number,
  nextZoom: number,
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number
): { zoom: number; offset: CropOffset } {
  const safeCurrent = clampCropZoom(currentZoom);
  const safeNext = clampCropZoom(nextZoom);
  const ratio = safeNext / safeCurrent;

  const scaledOffset: CropOffset = {
    x: currentOffset.x * ratio,
    y: currentOffset.y * ratio,
  };

  return {
    zoom: safeNext,
    offset: clampCropOffset(scaledOffset, imageWidth, imageHeight, frameWidth, frameHeight, safeNext),
  };
}

/**
 * Maps the visible crop frame back to source pixel coordinates on the (already-rotated) image.
 */
export function computeSourceCropRect(
  imageWidth: number,
  imageHeight: number,
  frameWidth: number,
  frameHeight: number,
  zoom: number,
  offset: CropOffset
): SourceCropRect {
  const safeImgW = Math.max(1, imageWidth);
  const safeImgH = Math.max(1, imageHeight);
  const safeZoom = clampCropZoom(zoom);

  const clamped = clampCropOffset(offset, safeImgW, safeImgH, frameWidth, frameHeight, safeZoom);
  const base = computeBaseCoverSize(safeImgW, safeImgH, frameWidth, frameHeight);
  const scaledW = base.width * safeZoom;
  const scaledH = base.height * safeZoom;

  // Center of image in frame-local coordinates is (frameWidth/2 + offset.x, frameHeight/2 + offset.y).
  // Top-left of image in frame-local coordinates:
  const imageLeft = frameWidth / 2 + clamped.x - scaledW / 2;
  const imageTop = frameHeight / 2 + clamped.y - scaledH / 2;

  const pxPerDisplayX = safeImgW / scaledW;
  const pxPerDisplayY = safeImgH / scaledH;

  const rawSx = -imageLeft * pxPerDisplayX;
  const rawSy = -imageTop * pxPerDisplayY;
  const rawSw = frameWidth * pxPerDisplayX;
  const rawSh = frameHeight * pxPerDisplayY;

  const sw = Math.min(safeImgW, Math.max(1, Math.round(rawSw)));
  const sh = Math.min(safeImgH, Math.max(1, Math.round(rawSh)));
  const sx = Math.min(safeImgW - sw, Math.max(0, Math.round(rawSx)));
  const sy = Math.min(safeImgH - sh, Math.max(0, Math.round(rawSy)));

  return { sx, sy, sw, sh };
}
