import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { APP_ASSETS } from '../constants/assets';
import { getFriendlyErrorMessage } from '../lib/firebase';
import {
  createMemory,
  deleteMemory,
  updateMemory,
} from '../lib/firestoreService';
import type { Memory, UserProfile } from '../types/models';
import { formatDisplayDate, validateMemoryInput } from '../utils/wishbook';
import { ConfirmDialog } from './ConfirmDialog';
import { ImageUploadField } from './ImageUploadField';
import { ResilientImage } from './ResilientImage';
import { useToast } from './ToastProvider';

interface MemoriesViewProps {
  coupleId: string;
  currentUserProfile: UserProfile;
  partnerProfile: UserProfile | null;
  memories: Memory[];
  loading: boolean;
}

export const MemoriesView: React.FC<MemoriesViewProps> = ({
  coupleId,
  currentUserProfile,
  partnerProfile,
  memories,
  loading,
}) => {
  const { showToast } = useToast();

  // Lightbox
  const [lightboxMemory, setLightboxMemory] = useState<Memory | null>(null);

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMemory, setEditingMemory] = useState<Memory | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [caption, setCaption] = useState('');
  const [memoryDate, setMemoryDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [deletingMemory, setDeletingMemory] = useState<Memory | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    if (!lightboxMemory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxMemory(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxMemory]);

  const openCreate = () => {
    setEditingMemory(null);
    setImageUrl('');
    setCaption('');
    setMemoryDate(new Date().toISOString().slice(0, 10));
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (memory: Memory) => {
    setEditingMemory(memory);
    setImageUrl(memory.imageUrl);
    setCaption(memory.caption);
    setMemoryDate(memory.memoryDate);
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateMemoryInput({ imageUrl, caption, memoryDate });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      if (editingMemory) {
        await updateMemory(editingMemory.id, { imageUrl, caption, memoryDate });
        showToast('Memory updated.');
      } else {
        await createMemory({
          coupleId,
          createdBy: currentUserProfile.uid,
          imageUrl,
          caption,
          memoryDate,
        });
        showToast('Polaroid added to your Memory Gallery.');
      }
      setModalOpen(false);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingMemory) return;
    setDeleteBusy(true);
    try {
      await deleteMemory(deletingMemory.id);
      if (lightboxMemory?.id === deletingMemory.id) setLightboxMemory(null);
      setDeletingMemory(null);
      showToast('Memory removed.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const authorName = (uid: string) => {
    if (uid === currentUserProfile.uid) return currentUserProfile.nickname;
    if (partnerProfile && uid === partnerProfile.uid) return partnerProfile.nickname;
    return 'Partner';
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[#173D32]/12 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
            Polaroid Scrapbook
          </p>
          <h1 className="font-serif-editorial mt-1 text-4xl font-semibold text-[#173D32]">
            Memory Gallery
          </h1>
          <p className="mt-1 text-sm text-[#49635A]">
            Frame your favorite snapshots, cozy dates, and winter stories side by side.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#173D32] px-5 py-2.5 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4 text-[#D5B56E]" />
          Add a Memory
        </button>
      </header>

      {/* Gallery Grid */}
      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-80 animate-pulse rounded-xl bg-white p-3.5 shadow-sm" />
          ))}
        </div>
      ) : memories.length === 0 ? (
        <div className="paper-card mx-auto max-w-xl rounded-3xl p-8 text-center sm:p-10">
          <div className="mx-auto w-48 overflow-hidden rounded-2xl">
            <ResilientImage
              src={APP_ASSETS.emptyWishbookWreath}
              alt="Christmas wreath"
              fallbackKind="memory"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <h2 className="font-serif-editorial mt-5 text-2xl font-semibold text-[#173D32]">
            Our story starts here.
          </h2>
          <button
            type="button"
            onClick={openCreate}
            className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2.5 text-sm font-semibold text-[#F8F0DF]"
          >
            <Plus className="h-4 w-4 text-[#D5B56E]" />
            Frame Your First Memory
          </button>
        </div>
      ) : (
        <div className="columns-1 gap-6 space-y-6 sm:columns-2 lg:columns-3">
          {memories.map((memory) => (
            <figure
              key={memory.id}
              className="break-inside-avoid rounded-xl border border-[#173D32]/10 bg-white p-3.5 pb-5 shadow-md transition-transform duration-150 hover:-translate-y-0.5"
            >
              <button
                type="button"
                onClick={() => setLightboxMemory(memory)}
                aria-label={`View memory: ${memory.caption}`}
                className="block w-full overflow-hidden rounded-lg bg-[#173D32]/5 focus-visible:outline-2 focus-visible:outline-[#8B2838]"
              >
                <ResilientImage
                  src={memory.imageUrl}
                  alt={memory.caption}
                  fallbackTitle={memory.caption}
                  fallbackKind="memory"
                  className="aspect-[4/3] w-full object-cover"
                />
              </button>

              <figcaption className="mt-4 px-1">
                <p className="font-serif-editorial text-xl leading-snug text-[#173D32]">
                  {memory.caption}
                </p>

                <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#49635A]">
                  <span className="inline-flex items-center gap-1.5">
                    {memory.memoryDate ? (
                      <>
                        <Calendar className="h-3.5 w-3.5 text-[#8B2838]" />
                        {formatDisplayDate(memory.memoryDate)}
                      </>
                    ) : (
                      'Timeless moment'
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{authorName(memory.createdBy)}</span>
                  </span>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(memory)}
                      aria-label={`Edit memory "${memory.caption}"`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[#49635A] hover:bg-[#173D32]/8 hover:text-[#173D32]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingMemory(memory)}
                      aria-label={`Delete memory "${memory.caption}"`}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-[#8B2838] hover:bg-[#8B2838]/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      <AnimatePresence>
        {lightboxMemory ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Memory lightbox"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightboxMemory(null)}
              className="absolute inset-0 bg-[#102B23]/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-3xl overflow-hidden rounded-2xl bg-white p-4 pb-6 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setLightboxMemory(null)}
                aria-label="Close lightbox"
                className="absolute top-6 right-6 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-[#102B23]/75 text-white hover:bg-[#102B23]"
              >
                <X className="h-5 w-5" />
              </button>
              <div className="overflow-hidden rounded-xl bg-[#173D32]/5">
                <ResilientImage
                  src={lightboxMemory.imageUrl}
                  alt={lightboxMemory.caption}
                  fallbackTitle={lightboxMemory.caption}
                  fallbackKind="memory"
                  className="max-h-[70vh] w-full object-contain"
                />
              </div>
              <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 px-1">
                <p className="font-serif-editorial text-2xl text-[#173D32]">
                  {lightboxMemory.caption}
                </p>
                <p className="text-xs text-[#49635A]">
                  {lightboxMemory.memoryDate
                    ? formatDisplayDate(lightboxMemory.memoryDate)
                    : 'Shared memory'}{' '}
                  · Added by {authorName(lightboxMemory.createdBy)}
                </p>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Create / Edit Memory Modal */}
      <AnimatePresence>
        {modalOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="memory-form-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !saving && setModalOpen(false)}
              className="absolute inset-0 bg-[#102B23]/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="paper-card relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 sm:p-7"
            >
              <div className="flex items-center justify-between gap-4">
                <h2
                  id="memory-form-title"
                  className="font-serif-editorial text-3xl font-semibold text-[#173D32]"
                >
                  {editingMemory ? 'Edit Memory' : 'Frame a New Memory'}
                </h2>
                <button
                  type="button"
                  onClick={() => !saving && setModalOpen(false)}
                  aria-label="Close memory form"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSave} className="mt-5 space-y-4" noValidate>
                <div>
                  <ImageUploadField coupleId={coupleId} uid={currentUserProfile.uid} onChange={setImageUrl} onUploadingChange={setImageUploading} disabled={saving} />
                  <label htmlFor="mem-url" className="block text-xs font-semibold text-[#173D32]">
                    Photo URL *
                  </label>
                  <input
                    id="mem-url"
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://example.com/our-winter-photo.jpg"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                  {errors.imageUrl ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{errors.imageUrl}</p>
                  ) : null}
                  {imageUrl.trim() ? (
                    <div className="mt-3 overflow-hidden rounded-xl border border-[#173D32]/12 bg-white p-2">
                      <ResilientImage
                        src={imageUrl}
                        alt="Memory preview"
                        fallbackTitle={caption || 'Photo preview'}
                        fallbackKind="memory"
                        className="aspect-[4/3] w-full rounded-lg object-cover"
                      />
                    </div>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="mem-caption"
                    className="block text-xs font-semibold text-[#173D32]"
                  >
                    Caption *
                  </label>
                  <textarea
                    id="mem-caption"
                    rows={3}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Walking under the fairy lights with hot cocoa..."
                    maxLength={600}
                    className="mt-1.5 w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                  {errors.caption ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{errors.caption}</p>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="mem-date" className="block text-xs font-semibold text-[#173D32]">
                    Memory Date
                  </label>
                  <input
                    id="mem-date"
                    type="date"
                    value={memoryDate}
                    onChange={(e) => setMemoryDate(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32]"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    disabled={saving}
                    className="min-h-[44px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-sm font-medium text-[#173D32]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || imageUploading}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2 text-sm font-semibold text-[#F8F0DF] hover:bg-[#102B23] disabled:opacity-60"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : editingMemory ? (
                      'Save Changes'
                    ) : (
                      'Save Memory'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deletingMemory)}
        title="Delete this memory?"
        description="This Polaroid will be permanently removed from your shared gallery."
        confirmLabel="Delete Memory"
        busy={deleteBusy}
        onConfirm={handleDelete}
        onCancel={() => setDeletingMemory(null)}
      />
    </div>
  );
};
