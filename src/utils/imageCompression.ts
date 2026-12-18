export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB source file input allowed before compression
export const MAX_IMAGE_DATA_URL_LENGTH = 420_000; // Fits comfortably inside Firestore's 1 MiB doc limit
export const ACCEPTED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface ImageDimensionResult {
  width: number;
  height: number;
}

/**
 * Computes aspect-preserving target dimensions capped at maxDimension on the longest edge.
 */
export function fitImageDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxDimension: number
): ImageDimensionResult {
  if (sourceWidth <= 0 || sourceHeight <= 0 || maxDimension <= 0) {
    return { width: 1, height: 1 };
  }
  const longest = Math.max(sourceWidth, sourceHeight);
  if (longest <= maxDimension) {
    return { width: Math.round(sourceWidth), height: Math.round(sourceHeight) };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  };
}

export function isValidImageDataUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 24 || trimmed.length > 450_000) return false;
  return (
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  );
}

export function validateImageFileForUpload(file: { type: string; size: number }): string | null {
  if (!ACCEPTED_IMAGE_MIME_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_MIME_TYPES)[number])) {
    return 'Choose a JPG, PNG, or WebP image.';
  }
  if (file.size <= 0) {
    return 'This image file appears to be empty.';
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return 'Image file must be smaller than 10 MB.';
  }
  return null;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read this image file. Please try another JPG, PNG, or WebP image.'));
    };
    img.src = objectUrl;
  });
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): string {
  const result = canvas.toDataURL(mimeType, quality);
  // Some browsers fall back to image/png if image/webp is unsupported; use jpeg in that case
  if (mimeType === 'image/webp' && !result.startsWith('data:image/webp;base64,')) {
    return canvas.toDataURL('image/jpeg', quality);
  }
  return result;
}

/**
 * Compresses and resizes a user-selected image file into a compact data URL
 * so it can be stored directly in Cloud Firestore without requiring Firebase Storage.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options: {
    maxDimension?: number;
    maxDataUrlLength?: number;
    onProgress?: (percent: number) => void;
  } = {}
): Promise<string> {
  const fileError = validateImageFileForUpload(file);
  if (fileError) {
    throw new Error(fileError);
  }

  const maxDimension = options.maxDimension ?? 960;
  const maxLength = options.maxDataUrlLength ?? MAX_IMAGE_DATA_URL_LENGTH;

  options.onProgress?.(20);
  const img = await loadImageElement(file);
  options.onProgress?.(50);

  const dimensionSteps = [maxDimension, Math.min(maxDimension, 720), Math.min(maxDimension, 520)];
  const qualitySteps = [0.82, 0.72, 0.6, 0.48];

  let bestCandidate = '';

  for (const dim of dimensionSteps) {
    const { width, height } = fitImageDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      dim
    );
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression is not supported in this browser.');
    }

    // Fill warm cream behind transparent PNGs when encoding to JPEG/WebP
    ctx.fillStyle = '#FCF8EF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of qualitySteps) {
      const candidate = encodeCanvas(canvas, 'image/webp', quality);
      bestCandidate = candidate;
      if (candidate.length <= maxLength && isValidImageDataUrl(candidate)) {
        options.onProgress?.(100);
        return candidate;
      }
    }
  }

  if (bestCandidate && bestCandidate.length <= 450_000 && isValidImageDataUrl(bestCandidate)) {
    options.onProgress?.(100);
    return bestCandidate;
  }

  throw new Error('This image is still too large after compression. Please try a smaller photo.');
}
