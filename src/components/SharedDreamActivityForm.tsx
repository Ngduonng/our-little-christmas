import React, { useEffect, useState } from 'react';
import {
  BedDouble,
  Landmark,
  Loader2,
  MapPin,
  ShoppingBag,
  Sparkles,
  Ticket,
  TrainFront,
  Utensils,
} from 'lucide-react';
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_STATUSES,
  type ActivityCategory,
  type ActivityStatus,
  type SharedDreamActivity,
} from '../types/models';
import {
  ACTIVITY_TEMPLATES,
  activityToFormValues,
  createInitialActivityForm,
  validateActivityInput,
  type ActivityFormValues,
  type ActivityTemplate,
} from '../utils/dreamItinerary';
import { formatVnd, parseVndInput } from '../utils/wishbook';
import type { DreamActivityWriteInput } from '../lib/firestoreService';

export const ACTIVITY_CATEGORY_META: Record<
  ActivityCategory,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    toneClass: string;
  }
> = {
  Attraction: {
    label: 'Attraction',
    icon: Landmark,
    toneClass: 'bg-[#173D32]/8 text-[#173D32]',
  },
  Food: {
    label: 'Food',
    icon: Utensils,
    toneClass: 'bg-[#8B2838]/10 text-[#8B2838]',
  },
  Transport: {
    label: 'Transport',
    icon: TrainFront,
    toneClass: 'bg-[#49635A]/12 text-[#173D32]',
  },
  Accommodation: {
    label: 'Accommodation',
    icon: BedDouble,
    toneClass: 'bg-[#D5B56E]/22 text-[#173D32]',
  },
  Shopping: {
    label: 'Shopping',
    icon: ShoppingBag,
    toneClass: 'bg-[#8B2838]/8 text-[#8B2838]',
  },
  Entertainment: {
    label: 'Entertainment',
    icon: Ticket,
    toneClass: 'bg-[#D5B56E]/24 text-[#173D32]',
  },
  Other: {
    label: 'Other',
    icon: Sparkles,
    toneClass: 'bg-[#173D32]/6 text-[#49635A]',
  },
};

interface SharedDreamActivityFormProps {
  mode: 'create' | 'edit';
  defaultDate: string;
  editingActivity?: SharedDreamActivity | null;
  initialTemplateId?: ActivityTemplate['id'];
  sortOrderForCreate: number;
  submitting: boolean;
  onSubmit: (payload: DreamActivityWriteInput) => Promise<void>;
  onCancel: () => void;
}

export const SharedDreamActivityForm: React.FC<SharedDreamActivityFormProps> = ({
  mode,
  defaultDate,
  editingActivity,
  initialTemplateId,
  sortOrderForCreate,
  submitting,
  onSubmit,
  onCancel,
}) => {
  const [values, setValues] = useState<ActivityFormValues>(() => {
    if (mode === 'edit' && editingActivity) {
      return activityToFormValues(editingActivity);
    }
    const tpl = initialTemplateId
      ? ACTIVITY_TEMPLATES.find((t) => t.id === initialTemplateId)
      : undefined;
    return createInitialActivityForm(defaultDate, tpl);
  });
  const [activeTemplateId, setActiveTemplateId] = useState<ActivityTemplate['id'] | null>(
    mode === 'create' ? initialTemplateId ?? null : null
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (mode === 'edit' && editingActivity) {
      setValues(activityToFormValues(editingActivity));
      setActiveTemplateId(null);
      setErrors({});
    }
  }, [mode, editingActivity]);

  const updateField = <K extends keyof ActivityFormValues>(
    field: K,
    nextValue: ActivityFormValues[K]
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (errors[field]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  };

  const applyTemplate = (template: ActivityTemplate) => {
    setActiveTemplateId(template.id);
    setValues((prev) => ({
      ...prev,
      title: template.defaults.title ?? '',
      category: template.defaults.category ?? prev.category,
      startTime: template.defaults.startTime ?? '',
      endTime: template.defaults.endTime ?? '',
      notes: template.defaults.notes ?? '',
    }));
    setErrors({});
  };

  const parsedCostPreview = parseVndInput(values.estimatedCost);
  const showCostPreview =
    values.estimatedCost.trim() !== '' &&
    Number.isFinite(parsedCostPreview) &&
    parsedCostPreview > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const validationErrors = validateActivityInput({
      title: values.title,
      date: values.date,
      startTime: values.startTime,
      endTime: values.endTime,
      category: values.category,
      status: values.status,
      locationName: values.locationName,
      address: values.address,
      mapsUrl: values.mapsUrl,
      notes: values.notes,
      estimatedCost: values.estimatedCost,
    });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    const estimatedCost = values.estimatedCost.trim()
      ? Math.max(0, Math.round(parseVndInput(values.estimatedCost)))
      : 0;

    await onSubmit({
      title: values.title.trim(),
      date: values.date.trim(),
      startTime: values.startTime.trim(),
      endTime: values.endTime.trim(),
      category: values.category,
      locationName: values.locationName.trim(),
      address: values.address.trim(),
      mapsUrl: values.mapsUrl.trim(),
      notes: values.notes.trim(),
      estimatedCost,
      currencyCode: editingActivity?.currencyCode || 'VND',
      status: values.status,
      sortOrder: mode === 'edit' && editingActivity ? editingActivity.sortOrder : sortOrderForCreate,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {mode === 'create' ? (
        <div>
          <p className="text-xs font-semibold text-[#173D32]">Quick templates</p>
          <p className="mt-0.5 text-xs text-[#49635A]">
            Pick a starter to pre-fill fields. Nothing is saved until you click Add Activity.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ACTIVITY_TEMPLATES.map((tpl) => {
              const isSelected = activeTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={submitting}
                  onClick={() => applyTemplate(tpl)}
                  className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                      : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
                  }`}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div>
        <label htmlFor="activity-title" className="block text-xs font-semibold text-[#173D32]">
          Activity title *
        </label>
        <input
          id="activity-title"
          type="text"
          value={values.title}
          onChange={(e) => updateField('title', e.target.value)}
          placeholder="e.g. Breakfast at pine hill cafe"
          maxLength={120}
          disabled={submitting}
          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] placeholder:text-[#49635A]/60 focus:border-[#173D32] focus:outline-none"
        />
        {errors.title ? <p className="mt-1 text-xs text-[#8B2838]">{errors.title}</p> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="activity-date" className="block text-xs font-semibold text-[#173D32]">
            Date *
          </label>
          <input
            id="activity-date"
            type="date"
            value={values.date}
            onChange={(e) => updateField('date', e.target.value)}
            disabled={submitting}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3 py-2 text-sm text-[#173D32] focus:border-[#173D32] focus:outline-none"
          />
          {errors.date ? <p className="mt-1 text-xs text-[#8B2838]">{errors.date}</p> : null}
        </div>

        <div>
          <label htmlFor="activity-start" className="block text-xs font-semibold text-[#173D32]">
            Start time
          </label>
          <input
            id="activity-start"
            type="time"
            value={values.startTime}
            onChange={(e) => updateField('startTime', e.target.value)}
            disabled={submitting}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3 py-2 text-sm tabular-nums text-[#173D32] focus:border-[#173D32] focus:outline-none"
          />
          {errors.startTime ? (
            <p className="mt-1 text-xs text-[#8B2838]">{errors.startTime}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="activity-end" className="block text-xs font-semibold text-[#173D32]">
            End time
          </label>
          <input
            id="activity-end"
            type="time"
            value={values.endTime}
            onChange={(e) => updateField('endTime', e.target.value)}
            disabled={submitting}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3 py-2 text-sm tabular-nums text-[#173D32] focus:border-[#173D32] focus:outline-none"
          />
          {errors.endTime ? <p className="mt-1 text-xs text-[#8B2838]">{errors.endTime}</p> : null}
        </div>
      </div>

      <div>
        <span className="block text-xs font-semibold text-[#173D32]">Category *</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {ACTIVITY_CATEGORIES.map((cat) => {
            const meta = ACTIVITY_CATEGORY_META[cat];
            const Icon = meta.icon;
            const active = values.category === cat;
            return (
              <button
                key={cat}
                type="button"
                disabled={submitting}
                onClick={() => updateField('category', cat)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                    : 'border-[#173D32]/15 bg-white text-[#173D32] hover:bg-[#F8F0DF]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {meta.label}
              </button>
            );
          })}
        </div>
        {errors.category ? <p className="mt-1 text-xs text-[#8B2838]">{errors.category}</p> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="activity-location" className="block text-xs font-semibold text-[#173D32]">
            Location name
          </label>
          <div className="relative mt-1.5">
            <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#49635A]/60" />
            <input
              id="activity-location"
              type="text"
              value={values.locationName}
              onChange={(e) => updateField('locationName', e.target.value)}
              placeholder="e.g. Xuan Huong Lake"
              maxLength={140}
              disabled={submitting}
              className="min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white py-2.5 pr-3.5 pl-9 text-sm text-[#173D32] placeholder:text-[#49635A]/60 focus:border-[#173D32] focus:outline-none"
            />
          </div>
          {errors.locationName ? (
            <p className="mt-1 text-xs text-[#8B2838]">{errors.locationName}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="activity-address" className="block text-xs font-semibold text-[#173D32]">
            Address
          </label>
          <input
            id="activity-address"
            type="text"
            value={values.address}
            onChange={(e) => updateField('address', e.target.value)}
            placeholder="Street, ward, or city"
            maxLength={240}
            disabled={submitting}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] placeholder:text-[#49635A]/60 focus:border-[#173D32] focus:outline-none"
          />
          {errors.address ? <p className="mt-1 text-xs text-[#8B2838]">{errors.address}</p> : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="activity-maps-url" className="block text-xs font-semibold text-[#173D32]">
            Google Maps link (optional)
          </label>
          <input
            id="activity-maps-url"
            type="url"
            value={values.mapsUrl}
            onChange={(e) => updateField('mapsUrl', e.target.value)}
            placeholder="https://maps.app.goo.gl/..."
            maxLength={1000}
            disabled={submitting}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] placeholder:text-[#49635A]/60 focus:border-[#173D32] focus:outline-none"
          />
          {errors.mapsUrl ? (
            <p className="mt-1 text-xs text-[#8B2838]">{errors.mapsUrl}</p>
          ) : (
            <p className="mt-1 text-[11px] text-[#49635A]">
              Leave blank to generate a search link from the location or address.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="activity-cost" className="block text-xs font-semibold text-[#173D32]">
            Estimated cost (VND)
          </label>
          <input
            id="activity-cost"
            type="text"
            inputMode="numeric"
            value={values.estimatedCost}
            onChange={(e) => updateField('estimatedCost', e.target.value)}
            placeholder="e.g. 250.000"
            disabled={submitting}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#173D32] placeholder:text-[#49635A]/60 focus:border-[#173D32] focus:outline-none"
          />
          {errors.estimatedCost ? (
            <p className="mt-1 text-xs text-[#8B2838]">{errors.estimatedCost}</p>
          ) : showCostPreview ? (
            <p className="mt-1 text-[11px] font-medium tabular-nums text-[#173D32]">
              {formatVnd(parsedCostPreview)}
            </p>
          ) : null}
        </div>
      </div>

      {mode === 'edit' ? (
        <div>
          <span className="block text-xs font-semibold text-[#173D32]">Status</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {ACTIVITY_STATUSES.map((st: ActivityStatus) => (
              <button
                key={st}
                type="button"
                disabled={submitting}
                onClick={() => updateField('status', st)}
                className={`min-h-[42px] rounded-xl border text-xs font-semibold transition-colors ${
                  values.status === st
                    ? st === 'Done'
                      ? 'border-[#173D32] bg-[#173D32] text-[#F8F0DF]'
                      : st === 'Skipped'
                        ? 'border-[#8B2838] bg-[#8B2838] text-white'
                        : 'border-[#173D32] bg-[#173D32]/10 text-[#173D32]'
                    : 'border-[#173D32]/15 bg-white text-[#49635A] hover:bg-[#F8F0DF]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <label htmlFor="activity-notes" className="block text-xs font-semibold text-[#173D32]">
          Notes
        </label>
        <textarea
          id="activity-notes"
          rows={3}
          value={values.notes}
          onChange={(e) => updateField('notes', e.target.value)}
          placeholder="Reservation details, dress code, or what to bring..."
          maxLength={1200}
          disabled={submitting}
          className="mt-1.5 w-full rounded-xl border border-[#173D32]/18 bg-white px-3.5 py-2.5 text-sm text-[#173D32] placeholder:text-[#49635A]/60 focus:border-[#173D32] focus:outline-none"
        />
        {errors.notes ? <p className="mt-1 text-xs text-[#8B2838]">{errors.notes}</p> : null}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#173D32]/10 pt-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="min-h-[44px] rounded-xl border border-[#173D32]/15 bg-white px-4 py-2 text-sm font-medium text-[#173D32] hover:bg-[#F8F0DF] disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#173D32] px-5 py-2 text-sm font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : mode === 'edit' ? (
            'Save Changes'
          ) : (
            'Add Activity'
          )}
        </button>
      </div>
    </form>
  );
};
