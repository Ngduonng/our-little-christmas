import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { compressImageFileToDataUrl } from '../utils/imageCompression';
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
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  value = '',
  onChange,
  onUploadingChange,
  disabled = false,
  maxDimension = 960,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const { showToast } = useToast();

  const processFile = async (file: File) => {
    setUploading(true);
    setProgress(10);
    onUploadingChange(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, {
        maxDimension,
        onProgress: (pct) => setProgress(pct),
      });
      onChange(dataUrl);
      showToast('Image ready to save.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not process this image.';
      showToast(message, 'error');
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  };

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled || uploading) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
      return;
    }
    showToast('Please drop a JPG, PNG, or WebP image file.', 'error');
  };

  const hasImage = value.trim().length > 0;

  return (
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
        disabled={disabled || uploading}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void processFile(file);
          event.currentTarget.value = '';
        }}
      />
      <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:justify-between sm:text-left">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#173D32]/7 text-[#173D32]">
            {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
          </span>
          <div>
            <p className="text-sm font-semibold text-[#173D32]">
              {uploading
                ? `Optimizing image… ${progress}%`
                : hasImage
                  ? 'Drop a new image to replace'
                  : 'Drop an image file here'}
            </p>
            <p className="text-xs text-[#49635A]">JPG, PNG or WebP · automatically resized &amp; saved to Firestore</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {hasImage && !uploading ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange('')}
              aria-label="Remove uploaded image"
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#8B2838]/20 bg-white px-3 py-2 text-xs font-semibold text-[#8B2838] hover:bg-[#8B2838]/8 disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              Remove
            </button>
          ) : null}
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            className="min-h-[40px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-xs font-semibold text-[#173D32] hover:bg-[#F8F0DF] disabled:opacity-50 whitespace-nowrap"
          >
            {uploading ? 'Please wait…' : hasImage ? 'Replace' : 'Choose image'}
          </button>
        </div>
      </div>
      {uploading ? (
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#173D32]/10"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Image optimization progress"
        >
          <div
            className="h-full rounded-full bg-[#D5B56E] transition-[width]"
            style={{ width: progress + '%' }}
          />
        </div>
      ) : null}
    </div>
  );
};
