import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import { coupleImageDownloadUrl, startCoupleImageUpload } from '../lib/storageService';
import { useToast } from './ToastProvider';

interface ImageUploadFieldProps {
  coupleId: string;
  uid: string;
  onChange: (url: string) => void;
  onUploadingChange: (uploading: boolean) => void;
  disabled?: boolean;
  visibility?: 'shared' | 'private';
}

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  coupleId,
  uid,
  onChange,
  onUploadingChange,
  disabled = false,
  visibility = 'shared',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const taskRef = useRef<ReturnType<typeof startCoupleImageUpload> | null>(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const { showToast } = useToast();

  useEffect(() => () => { taskRef.current?.cancel(); }, []);

  const upload = async (file: File) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      showToast('Choose a JPG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
      showToast('Images must be smaller than 5 MB.', 'error');
      return;
    }

    setUploading(true);
    setProgress(0);
    onUploadingChange(true);
    let unsubscribe = () => {};
    try {
      const task = startCoupleImageUpload(file, coupleId, uid, visibility);
      taskRef.current = task;
      unsubscribe = task.on('state_changed', (snapshot) => {
        setProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
      });
      const url = await coupleImageDownloadUrl(task);
      onChange(url);
      showToast('Image uploaded and ready to use.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Image upload failed.';
      showToast(message, 'error');
    } finally {
      unsubscribe();
      taskRef.current = null;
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
      void upload(file);
      return;
    }
    const droppedUrl = (event.dataTransfer.getData('text/uri-list') || event.dataTransfer.getData('text/plain'))
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
    if (droppedUrl) {
      try {
        const url = new URL(droppedUrl);
        if (url.protocol === 'https:' || url.protocol === 'http:') {
          onChange(url.href);
          showToast('Image link added. Check the preview before saving.');
        }
      } catch {
        showToast('Drop an image file or a valid image link.', 'error');
      }
    }
  };

  return (
    <div
      onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={onDrop}
      className={`mb-3 rounded-2xl border border-dashed px-4 py-4 transition-colors ${dragging ? 'border-[#8B2838] bg-[#8B2838]/5' : 'border-[#173D32]/25 bg-white/60'}`}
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
          if (file) void upload(file);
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
              {uploading ? `Uploading image… ${progress}%` : 'Drop an image here'}
            </p>
            <p className="text-xs text-[#49635A]">JPG, PNG or WebP · up to 5 MB. You can also drop an image link.</p>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          className="min-h-[40px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-xs font-semibold text-[#173D32] hover:bg-[#F8F0DF] disabled:opacity-50"
        >
          {uploading ? 'Please wait…' : 'Choose image'}
        </button>
      </div>
      {uploading ? (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#173D32]/10" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Image upload progress">
          <div className="h-full rounded-full bg-[#D5B56E] transition-[width]" style={{ width: progress + '%' }} />
        </div>
      ) : null}
    </div>
  );
};
