import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Loader2,
  Move,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { compressCroppedImageToDataUrl } from '../utils/imageCompression';
import {
  CROP_ASPECT_OPTIONS,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  adjustOffsetForZoom,
  clampCropOffset,
  computeBaseCoverSize,
  computeCropFrameSize,
  computeSourceCropRect,
  getAspectRatioValue,
  getRotatedDimensions,
  nextRotation,
  type CropAspectPreset,
  type CropOffset,
  type CropRotation,
  type CropShape,
  type Dimensions,
} from '../utils/imageCrop';

interface ImageCropModalProps {
  open: boolean;
  imageSrc: string | null;
  cropShape?: CropShape;
  defaultAspect?: CropAspectPreset;
  allowAspectSwitch?: boolean;
  maxDimension?: number;
  onCancel: () => void;
  onComplete: (croppedDataUrl: string) => void;
  onError?: (message: string) => void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  open,
  imageSrc,
  cropShape = 'rect',
  defaultAspect = '4:3',
  allowAspectSwitch = true,
  maxDimension = 960,
  onCancel,
  onComplete,
  onError,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const [stageSize, setStageSize] = useState<Dimensions>({ width: 480, height: 340 });
  const [naturalSize, setNaturalSize] = useState<Dimensions | null>(null);
  const [aspectPreset, setAspectPreset] = useState<CropAspectPreset>(
    cropShape === 'round' ? '1:1' : defaultAspect
  );
  const [cropView, setCropView] = useState<{ zoom: number; offset: CropOffset }>({
    zoom: 1,
    offset: { x: 0, y: 0 },
  });
  const { zoom, offset } = cropView;
  const [rotation, setRotation] = useState<CropRotation>(0);
  const [interacting, setInteracting] = useState(false);
  const [applying, setApplying] = useState(false);

  // Active pointer tracking for smooth drag and 2-finger pinch zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(
    null
  );
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);

  // Reset framing state each time a new image opens (preserving already-decoded dimensions for data/cached URLs)
  useEffect(() => {
    if (!open || !imageSrc) return;
    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      setNaturalSize({ width: imgEl.naturalWidth, height: imgEl.naturalHeight });
    } else {
      setNaturalSize(null);
    }
    setAspectPreset(cropShape === 'round' ? '1:1' : defaultAspect);
    setCropView({ zoom: 1, offset: { x: 0, y: 0 } });
    setRotation(0);
    setApplying(false);
    setInteracting(false);
    pointersRef.current.clear();
    dragStartRef.current = null;
    pinchStartRef.current = null;
  }, [open, imageSrc, cropShape, defaultAspect]);

  // Measure the interactive stage cleanly on desktop & mobile
  useEffect(() => {
    if (!open) return;
    const node = stageRef.current;
    if (!node) return;

    const updateSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateSize);
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !applying) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, applying, onCancel]);

  const aspectRatio = getAspectRatioValue(cropShape === 'round' ? '1:1' : aspectPreset);

  const frameSize = useMemo(
    () =>
      computeCropFrameSize(
        Math.max(180, stageSize.width - 36),
        Math.max(180, stageSize.height - 36),
        aspectRatio
      ),
    [stageSize.width, stageSize.height, aspectRatio]
  );

  const rotatedSize = useMemo(() => {
    if (!naturalSize) return null;
    return getRotatedDimensions(naturalSize.width, naturalSize.height, rotation);
  }, [naturalSize, rotation]);

  const baseCoverSize = useMemo(() => {
    if (!rotatedSize) return null;
    return computeBaseCoverSize(
      rotatedSize.width,
      rotatedSize.height,
      frameSize.width,
      frameSize.height
    );
  }, [rotatedSize, frameSize.width, frameSize.height]);

  // Re-clamp offset whenever frame ratio, rotation, or viewport changes
  useEffect(() => {
    if (!rotatedSize) return;
    setCropView((prev) => {
      const clamped = clampCropOffset(
        prev.offset,
        rotatedSize.width,
        rotatedSize.height,
        frameSize.width,
        frameSize.height,
        prev.zoom
      );
      if (clamped.x === prev.offset.x && clamped.y === prev.offset.y) return prev;
      return { ...prev, offset: clamped };
    });
  }, [rotatedSize, frameSize.width, frameSize.height]);

  const updateZoom = useCallback(
    (nextZoomValue: number) => {
      if (!rotatedSize) return;
      setCropView((prev) =>
        adjustOffsetForZoom(
          prev.offset,
          prev.zoom,
          nextZoomValue,
          rotatedSize.width,
          rotatedSize.height,
          frameSize.width,
          frameSize.height
        )
      );
    },
    [rotatedSize, frameSize.width, frameSize.height]
  );

  // Wheel-to-zoom over the crop stage without scrolling background content
  useEffect(() => {
    if (!open) return;
    const node = stageRef.current;
    if (!node) return;

    const handleWheel = (event: WheelEvent) => {
      if (!rotatedSize) return;
      event.preventDefault();
      const delta = -event.deltaY * 0.0018;
      setCropView((prev) =>
        adjustOffsetForZoom(
          prev.offset,
          prev.zoom,
          prev.zoom + delta,
          rotatedSize.width,
          rotatedSize.height,
          frameSize.width,
          frameSize.height
        )
      );
    };

    node.addEventListener('wheel', handleWheel, { passive: false });
    return () => node.removeEventListener('wheel', handleWheel);
  }, [open, rotatedSize, frameSize.width, frameSize.height]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!rotatedSize || applying) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setInteracting(true);

    if (pointersRef.current.size === 1) {
      dragStartRef.current = {
        x: event.clientX,
        y: event.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { distance: Math.max(1, dist), zoom };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!rotatedSize || !pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoomValue = pinchStartRef.current.zoom * (dist / pinchStartRef.current.distance);
      updateZoom(nextZoomValue);
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current) {
      const dx = event.clientX - dragStartRef.current.x;
      const dy = event.clientY - dragStartRef.current.y;
      const targetX = dragStartRef.current.offsetX + dx;
      const targetY = dragStartRef.current.offsetY + dy;
      setCropView((prev) => ({
        ...prev,
        offset: clampCropOffset(
          { x: targetX, y: targetY },
          rotatedSize.width,
          rotatedSize.height,
          frameSize.width,
          frameSize.height,
          prev.zoom
        ),
      }));
    }
  };

  const handlePointerUpOrCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 1) {
      const [remaining] = Array.from(pointersRef.current.values());
      dragStartRef.current = {
        x: remaining.x,
        y: remaining.y,
        offsetX: offset.x,
        offsetY: offset.y,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 0) {
      dragStartRef.current = null;
      pinchStartRef.current = null;
      setInteracting(false);
    }
  };

  const handleRotate = () => {
    setRotation((prev) => nextRotation(prev));
    setCropView((prev) => ({ ...prev, offset: { x: 0, y: 0 } }));
  };

  const handleReset = () => {
    setCropView({ zoom: 1, offset: { x: 0, y: 0 } });
    setRotation(0);
    setAspectPreset(cropShape === 'round' ? '1:1' : defaultAspect);
  };

  const handleApply = async () => {
    const img = imgRef.current;
    if (!img || !rotatedSize || applying) return;

    setApplying(true);
    try {
      const rect = computeSourceCropRect(
        rotatedSize.width,
        rotatedSize.height,
        frameSize.width,
        frameSize.height,
        zoom,
        offset
      );
      const dataUrl = await compressCroppedImageToDataUrl(img, {
        ...rect,
        rotation,
        maxDimension,
      });
      onComplete(dataUrl);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Could not apply crop to this image.';
      onError?.(message);
    } finally {
      setApplying(false);
    }
  };

  if (!open || !imageSrc || typeof document === 'undefined') return null;

  // Displayed unrotated CSS dimensions so after `rotate(rotation deg)` the image matches scaledW x scaledH
  const scaledW = baseCoverSize ? baseCoverSize.width * zoom : 0;
  const scaledH = baseCoverSize ? baseCoverSize.height * zoom : 0;
  const isSideways = rotation === 90 || rotation === 270;
  const imgCssWidth = isSideways ? scaledH : scaledW;
  const imgCssHeight = isSideways ? scaledW : scaledH;

  const stageW = Math.max(1, Math.round(stageSize.width));
  const stageH = Math.max(1, Math.round(stageSize.height));
  const cutLeft = (stageW - frameSize.width) / 2;
  const cutTop = (stageH - frameSize.height) / 2;
  const cutRadius = Math.min(frameSize.width, frameSize.height) / 2;
  const scrimPath =
    cropShape === 'round'
      ? `M0 0H${stageW}V${stageH}H0Z M${stageW / 2} ${stageH / 2 - cutRadius}a${cutRadius} ${cutRadius} 0 1 0 0 ${cutRadius * 2}a${cutRadius} ${cutRadius} 0 1 0 0 ${-cutRadius * 2}Z`
      : `M0 0H${stageW}V${stageH}H0Z M${cutLeft} ${cutTop}H${cutLeft + frameSize.width}V${cutTop + frameSize.height}H${cutLeft}Z`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-crop-dialog-title"
      data-testid="image-crop-modal"
      className="fixed inset-0 z-[58] flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={() => {
          if (!applying) onCancel();
        }}
        className="absolute inset-0 bg-[#102B23]/78"
      />

      <div className="relative z-10 flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[#173D32]/18 bg-[#FCF8EF] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#173D32]/12 px-5 py-3.5 sm:px-6">
          <div>
            <h2
              id="image-crop-dialog-title"
              className="font-serif-editorial text-2xl font-semibold text-[#173D32]"
            >
              Adjust Photo Framing
            </h2>
            <p className="text-xs text-[#49635A]">
              Drag to reposition and zoom to frame the exact area to display
            </p>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={onCancel}
            aria-label="Close photo editor"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#49635A] transition-colors hover:bg-[#173D32]/8 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Interactive Crop Stage */}
        <div className="overflow-y-auto px-4 pt-4 pb-2 sm:px-6">
          <div
            ref={stageRef}
            data-testid="image-crop-stage"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            className={`relative flex h-[280px] w-full select-none items-center justify-center overflow-hidden rounded-2xl bg-[#0F1816] touch-none sm:h-[340px] ${
              interacting ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            {/* Interactive photo layer */}
            <img
              key={imageSrc}
              ref={imgRef}
              src={imageSrc}
              alt="Photo being framed"
              draggable={false}
              onLoad={(event) => {
                const target = event.currentTarget;
                if (target.naturalWidth > 0 && target.naturalHeight > 0) {
                  setNaturalSize({
                    width: target.naturalWidth,
                    height: target.naturalHeight,
                  });
                }
              }}
              style={
                naturalSize && imgCssWidth > 0 && imgCssHeight > 0
                  ? {
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      width: `${imgCssWidth}px`,
                      height: `${imgCssHeight}px`,
                      maxWidth: 'none',
                      maxHeight: 'none',
                      transform: `translate(-50%, -50%) translate3d(${offset.x}px, ${offset.y}px, 0) rotate(${rotation}deg)`,
                      transformOrigin: 'center center',
                    }
                  : { opacity: 0, pointerEvents: 'none', position: 'absolute' }
              }
            />

            {!naturalSize ? (
              <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 text-[#F8F0DF]/85">
                <Loader2 className="h-6 w-6 animate-spin text-[#D5B56E]" />
                <span className="text-xs">Loading photo...</span>
              </div>
            ) : null}

            {/* Lightweight stage-bounded dark outer scrim with exact rect or circular cutout */}
            <svg
              aria-hidden="true"
              viewBox={`0 0 ${stageW} ${stageH}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-10 h-full w-full"
            >
              <path d={scrimPath} fill="rgba(10, 18, 16, 0.66)" fillRule="evenodd" />
            </svg>

            {/* 3x3 Rule-of-Thirds Grid & Corner Brackets */}
            <div
              aria-hidden="true"
              data-testid="image-crop-frame"
              style={{
                width: `${frameSize.width}px`,
                height: `${frameSize.height}px`,
              }}
              className={`pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 border-[1.5px] border-white/95 ${
                cropShape === 'round' ? 'rounded-full' : 'rounded-xs'
              }`}
            >
              {/* 3x3 Rule-of-Thirds Grid Lines */}
              <div
                className={`absolute inset-0 overflow-hidden transition-opacity duration-150 ${
                  cropShape === 'round' ? 'rounded-full' : ''
                } ${interacting ? 'opacity-100' : 'opacity-75'}`}
              >
                <span className="absolute inset-y-0 left-1/3 w-px bg-white/80 drop-shadow-[0_0_1px_rgba(0,0,0,0.85)]" />
                <span className="absolute inset-y-0 left-2/3 w-px bg-white/80 drop-shadow-[0_0_1px_rgba(0,0,0,0.85)]" />
                <span className="absolute inset-x-0 top-1/3 h-px bg-white/80 drop-shadow-[0_0_1px_rgba(0,0,0,0.85)]" />
                <span className="absolute inset-x-0 top-2/3 h-px bg-white/80 drop-shadow-[0_0_1px_rgba(0,0,0,0.85)]" />
              </div>

              {/* Crisp corner framing brackets for rectangular crops */}
              {cropShape === 'rect' ? (
                <>
                  <span className="absolute -top-0.5 -left-0.5 h-4 w-4 border-t-[2.5px] border-l-[2.5px] border-white" />
                  <span className="absolute -top-0.5 -right-0.5 h-4 w-4 border-t-[2.5px] border-r-[2.5px] border-white" />
                  <span className="absolute -bottom-0.5 -left-0.5 h-4 w-4 border-b-[2.5px] border-l-[2.5px] border-white" />
                  <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 border-b-[2.5px] border-r-[2.5px] border-white" />
                </>
              ) : null}
            </div>

            {/* Subtle interaction hint at bottom edge */}
            <div className="pointer-events-none absolute bottom-2.5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-[#0F1816]/80 px-3 py-1 text-[11px] font-medium text-[#F8F0DF]/90">
              <Move className="h-3 w-3 text-[#D5B56E]" />
              <span>Drag to move · Scroll or pinch to zoom</span>
            </div>
          </div>

          {/* Framing Controls */}
          <div className="mt-4 space-y-3.5">
            {/* Zoom Slider */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={applying || zoom <= MIN_CROP_ZOOM}
                onClick={() => updateZoom(zoom - 0.2)}
                aria-label="Zoom out"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#173D32]/15 bg-white text-[#173D32] transition-colors hover:bg-[#F8F0DF] disabled:opacity-40"
              >
                <ZoomOut className="h-4 w-4" />
              </button>

              <div className="flex flex-1 flex-col gap-1">
                <input
                  type="range"
                  min={MIN_CROP_ZOOM}
                  max={MAX_CROP_ZOOM}
                  step={0.02}
                  value={zoom}
                  disabled={applying || !naturalSize}
                  onChange={(event) => updateZoom(Number(event.target.value))}
                  aria-label="Zoom level"
                  className="h-2 w-full cursor-pointer accent-[#8B2838]"
                />
              </div>

              <button
                type="button"
                disabled={applying || zoom >= MAX_CROP_ZOOM}
                onClick={() => updateZoom(zoom + 0.2)}
                aria-label="Zoom in"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#173D32]/15 bg-white text-[#173D32] transition-colors hover:bg-[#F8F0DF] disabled:opacity-40"
              >
                <ZoomIn className="h-4 w-4" />
              </button>

              <span className="w-12 text-right font-mono text-xs font-semibold text-[#173D32] tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
            </div>

            {/* Aspect Ratio Selector + Rotate / Reset */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {cropShape === 'rect' && allowAspectSwitch ? (
                <div
                  role="group"
                  aria-label="Aspect ratio"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#173D32]/8 p-1"
                >
                  {CROP_ASPECT_OPTIONS.map((option) => {
                    const active = aspectPreset === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        disabled={applying}
                        onClick={() => setAspectPreset(option.id)}
                        className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-white text-[#173D32] shadow-xs'
                            : 'text-[#49635A] hover:text-[#173D32]'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs font-medium text-[#49635A]">Circular avatar frame (1:1)</p>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={applying || !naturalSize}
                  onClick={handleRotate}
                  aria-label="Rotate 90 degrees"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#173D32]/15 bg-white px-3 py-2 text-xs font-semibold text-[#173D32] transition-colors hover:bg-[#F8F0DF] disabled:opacity-40 whitespace-nowrap"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Rotate
                </button>
                <button
                  type="button"
                  disabled={applying || !naturalSize}
                  onClick={handleReset}
                  aria-label="Reset photo framing"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#173D32]/15 bg-white px-3 py-2 text-xs font-semibold text-[#49635A] transition-colors hover:bg-[#F8F0DF] hover:text-[#173D32] disabled:opacity-40 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-2 flex items-center justify-end gap-3 border-t border-[#173D32]/12 bg-[#FCF8EF] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            disabled={applying}
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-[#173D32]/18 bg-white px-5 py-2 text-sm font-medium text-[#173D32] transition-colors hover:bg-[#F8F0DF] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={applying || !naturalSize}
            onClick={handleApply}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60 whitespace-nowrap"
          >
            {applying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving Crop...
              </>
            ) : (
              <>
                <Check className="h-4 w-4 text-[#D5B56E]" />
                Apply Framing
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
