import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpDown,
  ExternalLink,
  Eye,
  Gift,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { APP_ASSETS } from '../constants/assets';
import { getFriendlyErrorMessage } from '../lib/firebase';
import {
  createSecretGift,
  createWish,
  deleteWish,
  updateWish,
} from '../lib/firestoreService';
import {
  PRIORITIES,
  SECRET_GIFT_STATUSES,
  WISH_CATEGORIES,
  type PartnerLabel,
  type Priority,
  type SecretGiftStatus,
  type UserProfile,
  type Wish,
  type WishCategory,
} from '../types/models';
import {
  filterAndSortWishes,
  formatVnd,
  validateSecretGiftInput,
  validateWishInput,
} from '../utils/wishbook';
import { ConfirmDialog } from './ConfirmDialog';
import { ImageUploadField } from './ImageUploadField';
import { PartnerAvatar, ResilientImage } from './ResilientImage';
import { useToast } from './ToastProvider';

interface WishlistViewProps {
  targetLabel: PartnerLabel;
  ownerProfile: UserProfile | null;
  currentUserProfile: UserProfile;
  coupleId: string;
  wishes: Wish[];
  loading: boolean;
}

export const WishlistView: React.FC<WishlistViewProps> = ({
  targetLabel,
  ownerProfile,
  currentUserProfile,
  coupleId,
  wishes,
  loading,
}) => {
  const { showToast } = useToast();
  const isOwnList = ownerProfile?.uid === currentUserProfile.uid;

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<WishCategory | 'All'>('All');
  const [sortBy, setSortBy] = useState<'priority' | 'newest'>('priority');

  // Detail modal
  const [selectedWish, setSelectedWish] = useState<Wish | null>(null);

  // Create / Edit Wish Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingWish, setEditingWish] = useState<Wish | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageUploading, setImageUploading] = useState(false);
  const [productUrl, setProductUrl] = useState('');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [category, setCategory] = useState<WishCategory>('Other');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [savingWish, setSavingWish] = useState(false);

  // Delete confirmation
  const [deletingWish, setDeletingWish] = useState<Wish | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Prepare Secret Gift Modal (only when viewing partner's wishlist)
  const [secretTargetWish, setSecretTargetWish] = useState<Wish | null>(null);
  const [secretNote, setSecretNote] = useState('');
  const [secretBudget, setSecretBudget] = useState('');
  const [secretStatus, setSecretStatus] = useState<SecretGiftStatus>('Planning');
  const [secretDate, setSecretDate] = useState('');
  const [secretErrors, setSecretErrors] = useState<Record<string, string>>({});
  const [savingSecret, setSavingSecret] = useState(false);

  const visibleWishes = useMemo(() => {
    const withTimestamps = wishes.map((w) => ({
      ...w,
      createdAtMs: w.createdAt?.toMillis() ?? 0,
    }));
    return filterAndSortWishes(withTimestamps, {
      search,
      category: categoryFilter,
      sortBy,
    });
  }, [wishes, search, categoryFilter, sortBy]);

  const openCreateForm = () => {
    setEditingWish(null);
    setName('');
    setDescription('');
    setImageUrl('');
    setProductUrl('');
    setEstimatedPrice('');
    setCategory('Fashion');
    setPriority('Medium');
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditForm = (wish: Wish) => {
    setEditingWish(wish);
    setName(wish.name);
    setDescription(wish.description);
    setImageUrl(wish.imageUrl);
    setProductUrl(wish.productUrl);
    setEstimatedPrice(String(wish.estimatedPrice || ''));
    setCategory(wish.category);
    setPriority(wish.priority);
    setFormErrors({});
    setFormOpen(true);
  };

  const handleSaveWish = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateWishInput({
      name,
      description,
      imageUrl,
      productUrl,
      estimatedPrice,
    });
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const priceNum = Number(String(estimatedPrice).replace(/[^\d]/g, '') || '0');
    setSavingWish(true);
    try {
      if (editingWish) {
        await updateWish(editingWish.id, {
          name,
          description,
          imageUrl,
          productUrl,
          estimatedPrice: priceNum,
          category,
          priority,
        });
        showToast('Wish updated.');
      } else {
        await createWish({
          coupleId,
          ownerId: currentUserProfile.uid,
          name,
          description,
          imageUrl,
          productUrl,
          estimatedPrice: priceNum,
          category,
          priority,
        });
        showToast('Wish tucked into your Christmas wishbook.');
      }
      setFormOpen(false);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSavingWish(false);
    }
  };

  const handleDeleteWish = async () => {
    if (!deletingWish) return;
    setDeleteBusy(true);
    try {
      await deleteWish(deletingWish.id);
      if (selectedWish?.id === deletingWish.id) setSelectedWish(null);
      setDeletingWish(null);
      showToast('Wish removed.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const openSecretGiftModal = (wish: Wish) => {
    setSecretTargetWish(wish);
    setSecretNote('');
    setSecretBudget(String(wish.estimatedPrice || ''));
    setSecretStatus('Planning');
    setSecretDate('');
    setSecretErrors({});
  };

  const handleCreateSecretGift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secretTargetWish) return;
    const errs = validateSecretGiftInput({
      giftName: secretTargetWish.name,
      imageUrl: secretTargetWish.imageUrl,
      productUrl: secretTargetWish.productUrl,
      personalNote: secretNote,
      plannedBudget: secretBudget,
      expectedGiftDate: secretDate,
    });
    setSecretErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const budgetNum = Number(String(secretBudget).replace(/[^\d]/g, '') || '0');
    setSavingSecret(true);
    try {
      await createSecretGift(currentUserProfile.uid, {
        coupleId,
        wishId: secretTargetWish.id,
        wishSnapshot: {
          name: secretTargetWish.name,
          imageUrl: secretTargetWish.imageUrl,
          estimatedPrice: secretTargetWish.estimatedPrice,
          productUrl: secretTargetWish.productUrl,
        },
        personalNote: secretNote,
        plannedBudget: budgetNum,
        status: secretStatus,
        expectedGiftDate: secretDate,
      });
      setSecretTargetWish(null);
      showToast('Saved privately to your Secret Gifts list.');
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSavingSecret(false);
    }
  };

  const headingTitle = targetLabel === 'Him' ? 'His Wishes' : 'Her Wishes';

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-[#173D32]/12 pb-6 sm:flex-row sm:items-end">
        <div className="flex items-center gap-4">
          <PartnerAvatar
            src={ownerProfile?.avatarUrl}
            name={ownerProfile?.nickname || targetLabel[0]}
            size="lg"
          />
          <div>
            <p className="text-xs font-semibold tracking-[0.16em] text-[#8B2838] uppercase">
              {isOwnList ? 'Your Personal Wishlist' : 'Partner’s Wishlist · Read Only'}
            </p>
            <h1 className="font-serif-editorial mt-0.5 text-4xl font-semibold text-[#173D32]">
              {headingTitle}
            </h1>
            <p className="mt-1 text-sm text-[#49635A]">
              {ownerProfile
                ? isOwnList
                  ? `Curate what makes your heart light up, ${ownerProfile.nickname}.`
                  : `Browse ${ownerProfile.nickname}’s wishes and quietly plan a secret Christmas surprise.`
                : `Waiting for your partner (${targetLabel}) to join your couple space.`}
            </p>
          </div>
        </div>

        {isOwnList ? (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#173D32] px-5 py-2.5 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 text-[#D5B56E]" />
            Add a Wish
          </button>
        ) : null}
      </header>

      {/* Search, Category Filter & Sort Controls */}
      <section aria-label="Filter and sort wishes" className="space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#49635A]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search wishes by keyword..."
              aria-label="Search wishes"
              className="min-h-[44px] w-full rounded-xl border border-[#173D32]/15 bg-white py-2 pr-4 pl-10 text-sm text-[#173D32] placeholder:text-[#49635A]/60 focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="sr-only" htmlFor="wish-category-select">
              Filter by category
            </label>
            <select
              id="wish-category-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as WishCategory | 'All')}
              className="min-h-[44px] rounded-xl border border-[#173D32]/15 bg-white px-3.5 py-2 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none"
            >
              <option value="All">All Categories</option>
              {WISH_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 rounded-xl border border-[#173D32]/15 bg-white p-1">
              <ArrowUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-[#49635A]" />
              <button
                type="button"
                onClick={() => setSortBy('priority')}
                className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sortBy === 'priority'
                    ? 'bg-[#173D32] text-[#F8F0DF]'
                    : 'text-[#49635A] hover:text-[#173D32]'
                }`}
              >
                Priority
              </button>
              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className={`min-h-[44px] rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sortBy === 'newest'
                    ? 'bg-[#173D32] text-[#F8F0DF]'
                    : 'text-[#49635A] hover:text-[#173D32]'
                }`}
              >
                Newest
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="paper-card animate-pulse overflow-hidden rounded-2xl">
              <div className="aspect-[4/3] bg-[#173D32]/10" />
              <div className="space-y-3 p-5">
                <div className="h-5 w-3/4 rounded bg-[#173D32]/10" />
                <div className="h-4 w-1/2 rounded bg-[#173D32]/10" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleWishes.length === 0 ? (
        <div className="paper-card mx-auto max-w-xl rounded-3xl p-8 text-center sm:p-10">
          <div className="mx-auto w-48 overflow-hidden rounded-2xl">
            <ResilientImage
              src={APP_ASSETS.emptyWishbookWreath}
              alt="Botanical Christmas wreath"
              fallbackKind="gift"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
          <h2 className="font-serif-editorial mt-5 text-2xl font-semibold text-[#173D32]">
            {wishes.length === 0
              ? "No wishes yet. Let's add your first little dream."
              : 'No wishes match your search'}
          </h2>
          {wishes.length === 0 && isOwnList ? (
            <button
              type="button"
              onClick={openCreateForm}
              className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2.5 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23]"
            >
              <Plus className="h-4 w-4 text-[#D5B56E]" />
              Add Your First Wish
            </button>
          ) : wishes.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('All');
              }}
              className="mt-5 inline-flex min-h-[44px] items-center rounded-xl border border-[#173D32]/18 bg-white px-4 py-2 text-xs font-semibold text-[#173D32] hover:bg-[#F8F0DF]"
            >
              Clear Filters
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleWishes.map((wish) => (
            <article
              key={wish.id}
              className="paper-card flex flex-col overflow-hidden rounded-2xl transition-transform duration-150 hover:-translate-y-0.5"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-[#173D32]/5">
                <ResilientImage
                  src={wish.imageUrl}
                  alt={wish.name}
                  fallbackTitle={wish.name}
                  fallbackKind="gift"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#49635A]">
                    <span>{wish.category}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        wish.priority === 'High'
                          ? 'font-semibold text-[#8B2838]'
                          : wish.priority === 'Medium'
                            ? 'font-medium text-[#173D32]'
                            : 'text-[#49635A]'
                      }
                    >
                      {wish.priority} Priority
                    </span>
                  </div>

                  <h3 className="font-serif-editorial mt-2 line-clamp-2 text-2xl font-semibold leading-snug text-[#173D32]">
                    {wish.name}
                  </h3>

                  <p className="tabular-nums mt-1.5 text-base font-semibold text-[#8B2838]">
                    {formatVnd(wish.estimatedPrice)}
                  </p>

                  {wish.description ? (
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#49635A]">
                      {wish.description}
                    </p>
                  ) : null}
                </div>

                <div className="mt-5 space-y-2.5 border-t border-[#173D32]/10 pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedWish(wish)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#173D32]/15 bg-white px-3 py-2 text-xs font-semibold text-[#173D32] transition-colors hover:bg-[#F8F0DF] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Details
                    </button>

                    {wish.productUrl ? (
                      <a
                        href={wish.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#173D32]/15 bg-white px-3 py-2 text-xs font-semibold text-[#173D32] transition-colors hover:bg-[#F8F0DF] whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Product Link
                      </a>
                    ) : null}
                  </div>

                  {isOwnList ? (
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditForm(wish)}
                        aria-label={`Edit "${wish.name}"`}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-[#49635A] transition-colors hover:bg-[#173D32]/8 hover:text-[#173D32]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingWish(wish)}
                        aria-label={`Delete "${wish.name}"`}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-[#8B2838] transition-colors hover:bg-[#8B2838]/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </div>
                  ) : (
                    /* Subtle private button — NEVER displays any claimed/prepared badge on partner's wishlist */
                    <button
                      type="button"
                      onClick={() => openSecretGiftModal(wish)}
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#173D32]/8 px-3 py-2 text-xs font-semibold text-[#173D32] transition-colors hover:bg-[#173D32] hover:text-[#F8F0DF]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Prepare a Secret Gift
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* View Details Modal */}
      <AnimatePresence>
        {selectedWish ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wish-detail-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedWish(null)}
              className="absolute inset-0 bg-[#102B23]/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="paper-card relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl"
            >
              <div className="relative aspect-[4/3] w-full bg-[#173D32]/5">
                <ResilientImage
                  src={selectedWish.imageUrl}
                  alt={selectedWish.name}
                  fallbackTitle={selectedWish.name}
                  fallbackKind="gift"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setSelectedWish(null)}
                  aria-label="Close wish details"
                  className="absolute top-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#102B23]/75 text-white transition-colors hover:bg-[#102B23]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="p-6">
                <p className="text-xs text-[#49635A]">
                  {selectedWish.category} · {selectedWish.priority} Priority
                </p>
                <h2
                  id="wish-detail-title"
                  className="font-serif-editorial mt-1.5 text-3xl font-semibold text-[#173D32]"
                >
                  {selectedWish.name}
                </h2>
                <p className="tabular-nums mt-2 text-lg font-semibold text-[#8B2838]">
                  {formatVnd(selectedWish.estimatedPrice)}
                </p>
                {selectedWish.description ? (
                  <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-[#49635A]">
                    {selectedWish.description}
                  </p>
                ) : null}

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  {selectedWish.productUrl ? (
                    <a
                      href={selectedWish.productUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-4 py-2.5 text-sm font-semibold text-[#F8F0DF] hover:bg-[#102B23]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Visit Product Link
                    </a>
                  ) : null}
                  {!isOwnList ? (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedWish;
                        setSelectedWish(null);
                        openSecretGiftModal(target);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#173D32]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#173D32] hover:bg-[#F8F0DF]"
                    >
                      <Lock className="h-4 w-4 text-[#8B2838]" />
                      Prepare a Secret Gift
                    </button>
                  ) : null}
                </div>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Create / Edit Wish Modal */}
      <AnimatePresence>
        {formOpen ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="wish-form-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !savingWish && setFormOpen(false)}
              className="absolute inset-0 bg-[#102B23]/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="paper-card relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl p-6 sm:p-7"
            >
              <div className="flex items-center justify-between gap-4">
                <h2
                  id="wish-form-title"
                  className="font-serif-editorial text-3xl font-semibold text-[#173D32]"
                >
                  {editingWish ? 'Edit Wish' : 'Add a Christmas Wish'}
                </h2>
                <button
                  type="button"
                  onClick={() => !savingWish && setFormOpen(false)}
                  aria-label="Close wish form"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveWish} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="wish-name" className="block text-xs font-semibold text-[#173D32]">
                    Wish Name *
                  </label>
                  <input
                    id="wish-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Cashmere Scarf in Warm Camel"
                    maxLength={140}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                  />
                  {formErrors.name ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{formErrors.name}</p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wish-price"
                      className="block text-xs font-semibold text-[#173D32]"
                    >
                      Estimated Price (VND ₫)
                    </label>
                    <input
                      id="wish-price"
                      type="number"
                      min="0"
                      step="1000"
                      value={estimatedPrice}
                      onChange={(e) => setEstimatedPrice(e.target.value)}
                      placeholder="1200000"
                      className="tabular-nums mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                    />
                    {estimatedPrice ? (
                      <p className="tabular-nums mt-1 text-xs text-[#49635A]">
                        Preview: {formatVnd(Number(estimatedPrice) || 0)}
                      </p>
                    ) : null}
                    {formErrors.estimatedPrice ? (
                      <p className="mt-1 text-xs text-[#8B2838]">{formErrors.estimatedPrice}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="wish-category"
                      className="block text-xs font-semibold text-[#173D32]"
                    >
                      Category
                    </label>
                    <select
                      id="wish-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as WishCategory)}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none"
                    >
                      {WISH_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#173D32]">Priority</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {PRIORITIES.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPriority(p)}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                          priority === p
                            ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                            : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="wish-description"
                    className="block text-xs font-semibold text-[#173D32]"
                  >
                    Notes &amp; Details (Size, Color, Why you love it)
                  </label>
                  <textarea
                    id="wish-description"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Size M, warm cream or deep pine..."
                    maxLength={1000}
                    className="mt-1.5 w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                  />
                  {formErrors.description ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{formErrors.description}</p>
                  ) : null}
                </div>

                <div>
                  <ImageUploadField coupleId={coupleId} uid={currentUserProfile.uid} onChange={setImageUrl} onUploadingChange={setImageUploading} disabled={savingWish} />
                  <label
                    htmlFor="wish-image-url"
                    className="block text-xs font-semibold text-[#173D32]"
                  >
                    Image URL (Optional)
                  </label>
                  <input
                    id="wish-image-url"
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://example.com/item-photo.jpg"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                  />
                  {formErrors.imageUrl ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{formErrors.imageUrl}</p>
                  ) : null}
                  {imageUrl.trim() ? (
                    <div className="mt-2.5 overflow-hidden rounded-xl border border-[#173D32]/12">
                      <ResilientImage
                        src={imageUrl}
                        alt="Wish preview"
                        fallbackTitle={name || 'Image preview'}
                        fallbackKind="gift"
                        className="h-36 w-full object-cover"
                      />
                    </div>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="wish-product-url"
                    className="block text-xs font-semibold text-[#173D32]"
                  >
                    Product Link (Optional)
                  </label>
                  <input
                    id="wish-product-url"
                    type="url"
                    value={productUrl}
                    onChange={(e) => setProductUrl(e.target.value)}
                    placeholder="https://shop.example.com/product"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none focus:ring-2 focus:ring-[#D5B56E]/45"
                  />
                  {formErrors.productUrl ? (
                    <p className="mt-1 text-xs text-[#8B2838]">{formErrors.productUrl}</p>
                  ) : null}
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    disabled={savingWish}
                    className="min-h-[44px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-sm font-medium text-[#173D32] hover:bg-[#F8F0DF]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingWish || imageUploading}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2 text-sm font-semibold text-[#F8F0DF] hover:bg-[#102B23] disabled:opacity-60"
                  >
                    {savingWish ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : editingWish ? (
                      'Save Changes'
                    ) : (
                      'Add Wish'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Prepare Secret Gift Modal (strictly private to logged-in user) */}
      <AnimatePresence>
        {secretTargetWish ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="secret-gift-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !savingSecret && setSecretTargetWish(null)}
              className="absolute inset-0 bg-[#102B23]/55 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="paper-card relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B2838]">
                    <Lock className="h-3.5 w-3.5" />
                    Strictly Private · Invisible to Your Partner
                  </p>
                  <h2
                    id="secret-gift-modal-title"
                    className="font-serif-editorial mt-1 text-3xl font-semibold text-[#173D32]"
                  >
                    Prepare a Secret Gift
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => !savingSecret && setSecretTargetWish(null)}
                  aria-label="Close secret gift modal"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 flex items-center gap-3.5 rounded-2xl border border-[#173D32]/10 bg-white p-3.5">
                <Gift className="h-5 w-5 shrink-0 text-[#8B2838]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#173D32]">
                    {secretTargetWish.name}
                  </p>
                  <p className="tabular-nums text-xs text-[#49635A]">
                    Wish estimate: {formatVnd(secretTargetWish.estimatedPrice)}
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateSecretGift} className="mt-5 space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="secret-budget"
                      className="block text-xs font-semibold text-[#173D32]"
                    >
                      Planned Budget (VND ₫)
                    </label>
                    <input
                      id="secret-budget"
                      type="number"
                      min="0"
                      step="1000"
                      value={secretBudget}
                      onChange={(e) => setSecretBudget(e.target.value)}
                      className="tabular-nums mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none"
                    />
                    {secretErrors.plannedBudget ? (
                      <p className="mt-1 text-xs text-[#8B2838]">{secretErrors.plannedBudget}</p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="secret-date"
                      className="block text-xs font-semibold text-[#173D32]"
                    >
                      Expected Gift Date
                    </label>
                    <input
                      id="secret-date"
                      type="date"
                      value={secretDate}
                      onChange={(e) => setSecretDate(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none"
                    />
                    {secretErrors.expectedGiftDate ? (
                      <p className="mt-1 text-xs text-[#8B2838]">{secretErrors.expectedGiftDate}</p>
                    ) : null}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#173D32]">Status</span>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {SECRET_GIFT_STATUSES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSecretStatus(st)}
                        className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                          secretStatus === st
                            ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                            : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="secret-note"
                    className="block text-xs font-semibold text-[#173D32]"
                  >
                    Private Note (Store, wrapping idea, hiding spot)
                  </label>
                  <textarea
                    id="secret-note"
                    rows={3}
                    value={secretNote}
                    onChange={(e) => setSecretNote(e.target.value)}
                    placeholder="Order 2 weeks before Dec 25, wrap in kraft paper with cedar ribbon..."
                    maxLength={1200}
                    className="mt-1.5 w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSecretTargetWish(null)}
                    disabled={savingSecret}
                    className="min-h-[44px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-sm font-medium text-[#173D32]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingSecret}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#8B2838] px-5 py-2 text-sm font-semibold text-white hover:bg-[#74202E] disabled:opacity-60"
                  >
                    {savingSecret ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      'Save Secret Plan'
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Delete Wish Confirmation */}
      <ConfirmDialog
        open={Boolean(deletingWish)}
        title="Remove this wish?"
        description={
          deletingWish
            ? `Are you sure you want to remove "${deletingWish.name}" from your wishlist?`
            : ''
        }
        confirmLabel="Remove Wish"
        busy={deleteBusy}
        onConfirm={handleDeleteWish}
        onCancel={() => setDeletingWish(null)}
      />
    </div>
  );
};
