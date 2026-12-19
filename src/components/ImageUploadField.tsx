import React, { useEffect, useRef, useState } from 'react';
import { Crop, ImagePlus, X } from 'lucide-react';
import { validateImageFileForUpload } from '../utils/imageCompression';
import type { CropAspectPreset, CropShape } from '../utils/imageCrop';
import { ImageCropModal } from './ImageCropModal';
import { useToast } from './ToastProvider';

interface ImageUploadFieldProps {
  coupleId?: string;
  uid?: string;
  value?: string;
  onChange: (url: string) => void;
  onUploadingChange: (uploading: boolean) => void;
  disabled?: boolean;
  visibility?: 'shared' | 'private';
  maxDimension?: number;
  cropShape?: CropShape;
  aspectPreset?: CropAspectPreset;
  allowAspectSwitch?: boolean;
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  value = '',
  onChange,
  onUploadingChange,
  disabled = false,
  maxDimension = 960,
  cropShape = 'rect',
  aspectPreset = '4:3',
  allowAspectSwitch = true,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const originalObjectUrlRef = useRef<string | null>(null);
  const pendingObjectUrlRef = useRef<string | null>(null);

  const [dragging, setDragging] = useState(false);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const { showToast } = useToast();

  // Revoke any object URLs cleanly on unmount
  useEffect(() => {
    return () => {
      if (originalObjectUrlRef.current) {
        URL.revokeObjectURL(originalObjectUrlRef.current);
      }
      if (pendingObjectUrlRef.current) {
        URL.revokeObjectURL(pendingObjectUrlRef.current);
      }
    };
  }, []);

  const openFileForCropping = (file: File) => {
    const fileError = validateImageFileForUpload(file);
    if (fileError) {
      showToast(fileError, 'error');
      return;
    }

    if (pendingObjectUrlRef.current) {
      URL.revokeObjectURL(pendingObjectUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    pendingObjectUrlRef.current = nextUrl;
    setCropSource(nextUrl);
    setCropOpen(true);
    onUploadingChange(true);
  };

  const handleOpenExistingForCropping = () => {
    const source = originalObjectUrlRef.current || value.trim();
    if (!source) return;
    setCropSource(source);
    setCropOpen(true);
    onUploadingChange(true);
  };

  const handleCancelCrop = () => {
    if (pendingObjectUrlRef.current) {
      URL.revokeObjectURL(pendingObjectUrlRef.current);
      pendingObjectUrlRef.current = null;
    }
    setCropOpen(false);
    setCropSource(null);
    onUploadingChange(false);
  };

  const handleCompleteCrop = (croppedDataUrl: string) => {
    // Keep the newly selected full-res file URL so the user can re-adjust framing cleanly
    if (pendingObjectUrlRef.current) {
      if (originalObjectUrlRef.current) {
        URL.revokeObjectURL(originalObjectUrlRef.current);
      }
      originalObjectUrlRef.current = pendingObjectUrlRef.current;
      pendingObjectUrlRef.current = null;
    }

    setCropOpen(false);
    setCropSource(null);
    onUploadingChange(false);
    onChange(croppedDataUrl);
    showToast('Photo framed & ready to save.');
  };

  const handleRemoveImage = () => {
    if (originalObjectUrlRef.current) {
      URL.revokeObjectURL(originalObjectUrlRef.current);
      originalObjectUrlRef.current = null;
    }
    onChange('');
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled || cropOpen) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      openFileForCropping(file);
      return;
    }
    showToast('Please drop a JPG, PNG, or WebP image file.', 'error');
  };

  const hasImage = value.trim().length > 0;

  return (
    <>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={onDrop}
        className={`rounded-2xl border border-dashed px-4 py-4 transition-colors ${
          dragging ? 'border-[#8B2838] bg-[#8B2838]/5' : 'border-[#173D32]/25 bg-white/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-label="Choose an image file"
          disabled={disabled || cropOpen}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) openFileForCropping(file);
            event.currentTarget.value = '';
          }}
        />
        <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-between sm:text-left">
          <div className="flex items-center gap-3">
            {hasImage ? (
              <img
                src={value}
                alt="Framed preview"
                className={`h-12 w-12 shrink-0 border border-[#173D32]/15 object-cover ${
                  cropShape === 'round' ? 'rounded-full' : 'rounded-xl'
                }`}
              />
            ) : (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#173D32]/7 text-[#173D32]">
                <ImagePlus className="h-5 w-5" />
              </span>
            )}
            <div>
              <p className="text-sm font-semibold text-[#173D32]">
                {hasImage ? 'Drop a new photo to replace' : 'Drop a photo here to upload & frame'}
              </p>
              <p className="text-xs text-[#49635A]">
                JPG, PNG or WebP · drag &amp; zoom inside the grid before saving
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {hasImage ? (
              <>
                <button
                  type="button"
                  disabled={disabled || cropOpen}
                  onClick={handleOpenExistingForCropping}
                  aria-label="Adjust photo framing"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#173D32]/18 bg-white px-3 py-2 text-xs font-semibold text-[#173D32] transition-colors hover:bg-[#F8F0DF] disabled:opacity-50 whitespace-nowrap"
                >
                  <Crop className="h-3.5 w-3.5 text-[#8B2838]" />
                  Adjust
                </button>
                <button
                  type="button"
                  disabled={disabled || cropOpen}
                  onClick={handleRemoveImage}
                  aria-label="Remove uploaded image"
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#8B2838]/20 bg-white px-3 py-2 text-xs font-semibold text-[#8B2838] transition-colors hover:bg-[#8B2838]/8 disabled:opacity-50 whitespace-nowrap"
                >
                  <X className="h-3.5 w-3.5" />
                  Remove
                </button>
              </>
            ) : null}
            <button
              type="button"
              disabled={disabled || cropOpen}
              onClick={() => inputRef.current?.click()}
              className="min-h-[40px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-xs font-semibold text-[#173D32] transition-colors hover:bg-[#F8F0DF] disabled:opacity-50 whitespace-nowrap"
            >
              {hasImage ? 'Replace' : 'Choose image'}
            </button>
          </div>
        </div>
      </div>

      <ImageCropModal
        open={cropOpen}
        imageSrc={cropSource}
        cropShape={cropShape}
        defaultAspect={aspectPreset}
        allowAspectSwitch={allowAspectSwitch}
        maxDimension={maxDimension}
        onCancel={handleCancelCrop}
        onComplete={handleCompleteCrop}
        onError={(message) => showToast(message, 'error')}
      />
    </>
  );
};
