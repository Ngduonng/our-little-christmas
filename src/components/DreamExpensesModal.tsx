import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { getFriendlyErrorMessage } from '../lib/firebase';
import { updateSharedDreamExpenses } from '../lib/firestoreService';
import {
  EXPENSE_BENEFICIARIES,
  type DreamExpense,
  type ExpenseBeneficiary,
  type PartnerLabel,
  type SharedDream,
} from '../types/models';
import {
  createExpenseId,
  filterDreamExpenses,
  formatSettlementLabel,
  getTodayDateString,
  MAX_EXPENSES_PER_DREAM,
  summarizeDreamExpenses,
  validateDreamExpenseInput,
} from '../utils/dreamExpenses';
import { formatDisplayDate, formatVnd, parseVndInput } from '../utils/wishbook';
import { useToast } from './ToastProvider';

interface DreamExpensesModalProps {
  dream: SharedDream | null;
  himName: string;
  herName: string;
  defaultPaidBy: PartnerLabel;
  onClose: () => void;
}

export const DreamExpensesModal: React.FC<DreamExpensesModalProps> = ({
  dream,
  himName,
  herName,
  defaultPaidBy,
  onClose,
}) => {
  const { showToast } = useToast();

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [paidBy, setPaidBy] = useState<PartnerLabel>(defaultPaidBy);
  const [forWhom, setForWhom] = useState<ExpenseBeneficiary>('Both');
  const [date, setDate] = useState(getTodayDateString());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Quick filters inside the ledger table
  const [paidByFilter, setPaidByFilter] = useState<PartnerLabel | 'All'>('All');
  const [forFilter, setForFilter] = useState<ExpenseBeneficiary | 'All'>('All');

  // Legacy single-cost conversion
  const [legacyPaidBy, setLegacyPaidBy] = useState<PartnerLabel>(defaultPaidBy);
  const [legacyForWhom, setLegacyForWhom] = useState<ExpenseBeneficiary>('Both');

  // Reset form & filters whenever a different dream opens
  useEffect(() => {
    if (!dream) return;
    setEditingId(null);
    setTitle('');
    setAmountInput('');
    setPaidBy(defaultPaidBy);
    setForWhom('Both');
    setDate(getTodayDateString());
    setNote('');
    setErrors({});
    setPaidByFilter('All');
    setForFilter('All');
    setLegacyPaidBy(defaultPaidBy);
    setLegacyForWhom('Both');
  }, [dream?.id, defaultPaidBy]);

  // Escape key closes modal safely
  useEffect(() => {
    if (!dream) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dream, saving, onClose]);

  const expenses = dream?.expenses ?? [];
  const hasLegacyTotal = Boolean(dream && dream.expenses.length === 0 && dream.cost > 0);
  const summary = useMemo(() => summarizeDreamExpenses(expenses), [expenses]);
  const filteredExpenses = useMemo(
    () =>
      filterDreamExpenses(expenses, {
        paidBy: paidByFilter,
        forWhom: forFilter,
      }).sort((a, b) => {
        const d = (b.date || '').localeCompare(a.date || '');
        if (d !== 0) return d;
        return b.createdAtMs - a.createdAtMs;
      }),
    [expenses, paidByFilter, forFilter]
  );
  const filteredSummary = useMemo(
    () => summarizeDreamExpenses(filteredExpenses),
    [filteredExpenses]
  );
  const parsedAmountPreview = useMemo(() => parseVndInput(amountInput), [amountInput]);

  const himLabel = himName && himName !== 'Him' ? `Him · ${himName}` : 'Him';
  const herLabel = herName && herName !== 'Her' ? `Her · ${herName}` : 'Her';

  const labelForPayer = (payer: PartnerLabel) => (payer === 'Him' ? himLabel : herLabel);
  const labelForBeneficiary = (target: ExpenseBeneficiary) => {
    if (target === 'Him') return 'His';
    if (target === 'Her') return 'Her';
    return 'Both';
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAmountInput('');
    setPaidBy(defaultPaidBy);
    setForWhom('Both');
    setDate(getTodayDateString());
    setNote('');
    setErrors({});
  };

  const startEdit = (item: DreamExpense) => {
    setEditingId(item.id);
    setTitle(item.title);
    setAmountInput(String(item.amount));
    setPaidBy(item.paidBy);
    setForWhom(item.forWhom);
    setDate(item.date || getTodayDateString());
    setNote(item.note);
    setErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dream) return;

    const errs = validateDreamExpenseInput({
      title,
      amount: amountInput,
      paidBy,
      forWhom,
      date,
      note,
    });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    if (!editingId && dream.expenses.length >= MAX_EXPENSES_PER_DREAM) {
      showToast(`This dream already has the maximum of ${MAX_EXPENSES_PER_DREAM} expenses.`, 'error');
      return;
    }

    const amount = parseVndInput(amountInput);
    const nextList: DreamExpense[] = editingId
      ? dream.expenses.map((row) =>
          row.id === editingId
            ? {
                ...row,
                title: title.trim(),
                amount,
                paidBy,
                forWhom,
                date: date.trim(),
                note: note.trim(),
              }
            : row
        )
      : [
          ...dream.expenses,
          {
            id: createExpenseId(),
            title: title.trim(),
            amount,
            paidBy,
            forWhom,
            date: date.trim(),
            note: note.trim(),
            createdAtMs: Date.now(),
          },
        ];

    setSaving(true);
    try {
      await updateSharedDreamExpenses(dream.id, nextList);
      showToast(
        editingId
          ? `Updated expense "${title.trim()}".`
          : `Recorded "${title.trim()}" (${formatVnd(amount)}).`
      );
      resetForm();
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRow = async (row: DreamExpense) => {
    if (!dream || saving) return;
    setSaving(true);
    try {
      const nextList = dream.expenses.filter((item) => item.id !== row.id);
      await updateSharedDreamExpenses(dream.id, nextList);
      if (editingId === row.id) resetForm();
      showToast(`Removed expense "${row.title}".`);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertLegacy = async () => {
    if (!dream || !hasLegacyTotal || saving) return;
    setSaving(true);
    try {
      const converted: DreamExpense = {
        id: createExpenseId(),
        title: `Previous total (${dream.title})`.slice(0, 120),
        amount: Math.round(dream.cost),
        paidBy: legacyPaidBy,
        forWhom: legacyForWhom,
        date: getTodayDateString(),
        note: 'Converted from single recorded total',
        createdAtMs: Date.now(),
      };
      await updateSharedDreamExpenses(dream.id, [converted]);
      showToast(`Moved ${formatVnd(dream.cost)} into the expense ledger.`);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const settlementText = formatSettlementLabel(
    summary.himNetBalance,
    himName || 'Him',
    herName || 'Her',
    formatVnd
  );

  return (
    <AnimatePresence>
      {dream ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dream-ledger-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !saving && onClose()}
            className="absolute inset-0 bg-[#102B23]/55"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="paper-card relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#173D32]/12 px-5 py-4 sm:px-7 sm:py-5">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8B2838]">
                  <Wallet className="h-3.5 w-3.5" />
                  <span>{dream.status}</span>
                  <span aria-hidden="true">·</span>
                  <span>Expense Ledger</span>
                </p>
                <h2
                  id="dream-ledger-title"
                  className="font-serif-editorial mt-0.5 truncate text-2xl font-semibold text-[#173D32] sm:text-3xl"
                >
                  {dream.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => !saving && onClose()}
                aria-label="Close expense ledger"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#49635A] hover:bg-[#173D32]/8 hover:text-[#173D32]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-7">
              {/* Summary Strip (single hairline surface, no nested bordered cards) */}
              <div className="border-b border-[#173D32]/12 pb-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <p className="text-xs font-medium text-[#49635A]">Total Recorded</p>
                    <p
                      data-testid="dream-ledger-total"
                      className="font-serif-editorial tabular-nums mt-0.5 text-2xl font-semibold text-[#173D32]"
                    >
                      {formatVnd(hasLegacyTotal ? dream.cost : summary.total)}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs text-[#49635A]">
                      {summary.itemCount} {summary.itemCount === 1 ? 'item' : 'items'}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-[#49635A]">Paid by {himLabel}</p>
                    <p className="tabular-nums mt-0.5 text-lg font-semibold text-[#173D32]">
                      {formatVnd(summary.paidByHim)}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs text-[#49635A]">
                      For His: {formatVnd(summary.forHim)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-[#49635A]">Paid by {herLabel}</p>
                    <p className="tabular-nums mt-0.5 text-lg font-semibold text-[#8B2838]">
                      {formatVnd(summary.paidByHer)}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs text-[#49635A]">
                      For Her: {formatVnd(summary.forHer)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-[#49635A]">Shared & Balance</p>
                    <p className="tabular-nums mt-0.5 text-lg font-semibold text-[#173D32]">
                      {formatVnd(summary.forBoth)}
                    </p>
                    <p className="tabular-nums mt-0.5 text-xs font-medium text-[#8B2838]">
                      {settlementText}
                    </p>
                  </div>
                </div>

                {/* Proportional Him vs Her Paid Bar */}
                {summary.total > 0 ? (
                  <div className="mt-4">
                    <div
                      className="flex h-2 w-full overflow-hidden rounded-full bg-[#173D32]/10"
                      aria-label={`${himLabel} paid ${summary.himPaidRatio}%, ${herLabel} paid ${summary.herPaidRatio}%`}
                    >
                      <div
                        className="h-full bg-[#173D32] transition-all duration-200"
                        style={{ width: `${summary.himPaidRatio}%` }}
                      />
                      <div
                        className="h-full bg-[#8B2838] transition-all duration-200"
                        style={{ width: `${summary.herPaidRatio}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-[#49635A] tabular-nums">
                      <span>
                        {himLabel} · {summary.himPaidRatio}%
                      </span>
                      <span>
                        {herLabel} · {summary.herPaidRatio}%
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Legacy single total migration banner */}
              {hasLegacyTotal ? (
                <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-[#D5B56E]/15 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs leading-relaxed text-[#173D32]">
                    <p className="font-semibold">
                      Previous recorded total: <span className="tabular-nums">{formatVnd(dream.cost)}</span>
                    </p>
                    <p className="mt-0.5 text-[#49635A]">
                      Assign who paid and who it was for to move it into this itemized table, or start adding rows below.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label="Who paid previous total"
                      value={legacyPaidBy}
                      onChange={(e) => setLegacyPaidBy(e.target.value as PartnerLabel)}
                      className="min-h-[40px] rounded-xl border border-[#173D32]/20 bg-white px-2.5 text-xs font-medium text-[#173D32]"
                    >
                      <option value="Him">Paid by {himLabel}</option>
                      <option value="Her">Paid by {herLabel}</option>
                    </select>
                    <select
                      aria-label="Who previous total was for"
                      value={legacyForWhom}
                      onChange={(e) => setLegacyForWhom(e.target.value as ExpenseBeneficiary)}
                      className="min-h-[40px] rounded-xl border border-[#173D32]/20 bg-white px-2.5 text-xs font-medium text-[#173D32]"
                    >
                      <option value="Both">For Both</option>
                      <option value="Him">For His</option>
                      <option value="Her">For Her</option>
                    </select>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConvertLegacy}
                      className="min-h-[40px] rounded-xl bg-[#173D32] px-3.5 text-xs font-semibold text-[#F8F0DF] hover:bg-[#102B23] disabled:opacity-60 whitespace-nowrap shrink-0"
                    >
                      Move to table
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Add / Edit Expense Form */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-4 space-y-3 border-b border-[#173D32]/12 pb-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#173D32]">
                    {editingId ? 'Edit Expense Item' : 'Add Expense Item'}
                  </h3>
                  {editingId ? (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs font-medium text-[#8B2838] hover:underline"
                    >
                      Cancel edit
                    </button>
                  ) : null}
                </div>

                <div className="grid gap-3.5 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label htmlFor="exp-title" className="block text-xs font-semibold text-[#173D32]">
                      Item Description *
                    </label>
                    <input
                      id="exp-title"
                      type="text"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
                      }}
                      placeholder="e.g. Homestay deposit, dinner, gift..."
                      maxLength={120}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3 py-2 text-sm text-[#173D32]"
                    />
                    {errors.title ? (
                      <p className="mt-1 text-xs text-[#8B2838]">{errors.title}</p>
                    ) : null}
                  </div>

                  <div className="sm:col-span-4">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="exp-amount" className="block text-xs font-semibold text-[#173D32]">
                        Amount (VND ₫) *
                      </label>
                      {Number.isFinite(parsedAmountPreview) && parsedAmountPreview > 0 ? (
                        <span className="tabular-nums text-xs font-semibold text-[#8B2838]">
                          {formatVnd(parsedAmountPreview)}
                        </span>
                      ) : null}
                    </div>
                    <input
                      id="exp-amount"
                      type="text"
                      inputMode="numeric"
                      value={amountInput}
                      onChange={(e) => {
                        setAmountInput(e.target.value);
                        if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                      }}
                      placeholder="e.g. 750000"
                      className="tabular-nums mt-1 min-h-[42px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3 py-2 text-sm text-[#173D32]"
                    />
                    {errors.amount ? (
                      <p className="mt-1 text-xs text-[#8B2838]">{errors.amount}</p>
                    ) : null}
                  </div>

                  <div className="sm:col-span-3">
                    <label htmlFor="exp-date" className="block text-xs font-semibold text-[#173D32]">
                      Date
                    </label>
                    <input
                      id="exp-date"
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3 py-2 text-sm text-[#173D32]"
                    />
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <span className="block text-xs font-semibold text-[#173D32]">Paid By</span>
                    <div className="mt-1 grid grid-cols-2 gap-1.5 rounded-xl bg-[#173D32]/6 p-1">
                      {(['Him', 'Her'] as PartnerLabel[]).map((payer) => {
                        const active = paidBy === payer;
                        return (
                          <button
                            key={payer}
                            type="button"
                            onClick={() => setPaidBy(payer)}
                            className={`min-h-[38px] truncate rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? payer === 'Him'
                                  ? 'bg-[#173D32] text-[#F8F0DF]'
                                  : 'bg-[#8B2838] text-white'
                                : 'text-[#49635A] hover:text-[#173D32]'
                            }`}
                          >
                            {labelForPayer(payer)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <span className="block text-xs font-semibold text-[#173D32]">Spent For</span>
                    <div className="mt-1 grid grid-cols-3 gap-1 rounded-xl bg-[#173D32]/6 p-1">
                      {EXPENSE_BENEFICIARIES.map((target) => {
                        const active = forWhom === target;
                        return (
                          <button
                            key={target}
                            type="button"
                            onClick={() => setForWhom(target)}
                            className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-white text-[#173D32] shadow-xs'
                                : 'text-[#49635A] hover:text-[#173D32]'
                            }`}
                          >
                            {labelForBeneficiary(target)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="sm:col-span-4">
                    <label htmlFor="exp-note" className="block text-xs font-semibold text-[#173D32]">
                      Note (Optional)
                    </label>
                    <input
                      id="exp-note"
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Short memo..."
                      maxLength={240}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-[#173D32]/18 bg-white px-3 py-2 text-sm text-[#173D32]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  {editingId ? (
                    <button
                      type="button"
                      onClick={resetForm}
                      disabled={saving}
                      className="min-h-[42px] rounded-xl border border-[#173D32]/18 bg-white px-4 text-xs font-semibold text-[#173D32] hover:bg-[#F8F0DF]"
                    >
                      Cancel
                    </button>
                  ) : null}
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#173D32] px-5 text-xs font-semibold text-[#F8F0DF] transition-colors hover:bg-[#102B23] disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : editingId ? (
                      <Check className="h-3.5 w-3.5 text-[#D5B56E]" />
                    ) : (
                      <Plus className="h-3.5 w-3.5 text-[#D5B56E]" />
                    )}
                    {editingId ? 'Save Changes' : 'Add Expense'}
                  </button>
                </div>
              </form>

              {/* Filter Toolbar & Expense Table */}
              <div className="mt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs font-medium text-[#49635A]">Paid by:</span>
                    {(['All', 'Him', 'Her'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPaidByFilter(p)}
                        className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          paidByFilter === p
                            ? 'bg-[#173D32] text-[#F8F0DF]'
                            : 'bg-[#173D32]/6 text-[#49635A] hover:bg-[#173D32]/12 hover:text-[#173D32]'
                        }`}
                      >
                        {p === 'All' ? 'All' : p === 'Him' ? himLabel : herLabel}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs font-medium text-[#49635A]">For:</span>
                    {(['All', ...EXPENSE_BENEFICIARIES] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setForFilter(f)}
                        className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          forFilter === f
                            ? 'bg-[#8B2838] text-white'
                            : 'bg-[#173D32]/6 text-[#49635A] hover:bg-[#173D32]/12 hover:text-[#173D32]'
                        }`}
                      >
                        {f === 'All' ? 'All' : labelForBeneficiary(f)}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredExpenses.length === 0 ? (
                  <div className="mt-5 rounded-2xl bg-[#173D32]/[0.03] px-4 py-10 text-center">
                    <p className="font-serif-editorial text-xl font-medium text-[#173D32]">
                      {expenses.length === 0
                        ? 'No expense items logged yet.'
                        : 'No expenses match this filter.'}
                    </p>
                    <p className="mt-1 text-xs text-[#49635A]">
                      {expenses.length === 0
                        ? 'Use the form above to record who paid and whether it was for His, Her, or Both.'
                        : 'Try clearing the Paid by or For filters to view all items.'}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Desktop Table */}
                    <div className="mt-4 hidden overflow-x-auto md:block">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#173D32]/15 text-xs font-semibold text-[#49635A]">
                            <th className="py-2.5 pr-4">Item</th>
                            <th className="py-2.5 pr-4">Paid by</th>
                            <th className="py-2.5 pr-4">For</th>
                            <th className="py-2.5 pr-4">Date</th>
                            <th className="py-2.5 pr-4 text-right">Amount (₫)</th>
                            <th className="py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#173D32]/10">
                          {filteredExpenses.map((row) => (
                            <tr
                              key={row.id}
                              className="transition-colors hover:bg-[#173D32]/[0.03]"
                            >
                              <td className="py-3 pr-4">
                                <p className="font-medium text-[#173D32]">{row.title}</p>
                                {row.note ? (
                                  <p className="mt-0.5 text-xs text-[#49635A]">{row.note}</p>
                                ) : null}
                              </td>
                              <td className="py-3 pr-4 text-xs font-semibold whitespace-nowrap">
                                <span
                                  className={
                                    row.paidBy === 'Him' ? 'text-[#173D32]' : 'text-[#8B2838]'
                                  }
                                >
                                  {labelForPayer(row.paidBy)}
                                </span>
                              </td>
                              <td className="py-3 pr-4 text-xs text-[#49635A] whitespace-nowrap">
                                {labelForBeneficiary(row.forWhom)}
                              </td>
                              <td className="py-3 pr-4 text-xs text-[#49635A] tabular-nums whitespace-nowrap">
                                {row.date ? formatDisplayDate(row.date) : '—'}
                              </td>
                              <td className="py-3 pr-4 text-right text-sm font-semibold text-[#173D32] tabular-nums whitespace-nowrap">
                                {formatVnd(row.amount)}
                              </td>
                              <td className="py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => startEdit(row)}
                                    disabled={saving}
                                    aria-label={`Edit expense "${row.title}"`}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#49635A] hover:bg-[#173D32]/10 hover:text-[#173D32]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRow(row)}
                                    disabled={saving}
                                    aria-label={`Delete expense "${row.title}"`}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#8B2838] hover:bg-[#8B2838]/10"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t border-[#173D32]/20 text-xs font-semibold text-[#173D32]">
                            <td className="py-3 pr-4" colSpan={4}>
                              Showing {filteredExpenses.length} of {expenses.length}{' '}
                              {expenses.length === 1 ? 'item' : 'items'}
                              <span className="ml-2 font-normal text-[#49635A] tabular-nums">
                                ({himLabel}: {formatVnd(filteredSummary.paidByHim)} · {herLabel}:{' '}
                                {formatVnd(filteredSummary.paidByHer)})
                              </span>
                            </td>
                            <td className="py-3 pr-4 text-right text-sm font-bold text-[#8B2838] tabular-nums whitespace-nowrap">
                              {formatVnd(filteredSummary.total)}
                            </td>
                            <td />
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Mobile Stacked List */}
                    <div className="mt-4 divide-y divide-[#173D32]/10 md:hidden">
                      {filteredExpenses.map((row) => (
                        <div key={row.id} className="py-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-medium text-[#173D32]">{row.title}</p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#49635A]">
                                <span
                                  className={`font-semibold ${
                                    row.paidBy === 'Him' ? 'text-[#173D32]' : 'text-[#8B2838]'
                                  }`}
                                >
                                  Paid by {labelForPayer(row.paidBy)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>For {labelForBeneficiary(row.forWhom)}</span>
                                {row.date ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">{formatDisplayDate(row.date)}</span>
                                  </>
                                ) : null}
                              </p>
                              {row.note ? (
                                <p className="mt-1 text-xs text-[#49635A]">{row.note}</p>
                              ) : null}
                            </div>
                            <p className="shrink-0 text-sm font-semibold text-[#173D32] tabular-nums">
                              {formatVnd(row.amount)}
                            </p>
                          </div>
                          <div className="mt-2 flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(row)}
                              disabled={saving}
                              aria-label={`Edit expense "${row.title}"`}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#49635A] hover:bg-[#173D32]/8"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(row)}
                              disabled={saving}
                              aria-label={`Delete expense "${row.title}"`}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#8B2838] hover:bg-[#8B2838]/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="flex items-center justify-between pt-3 text-xs font-semibold text-[#173D32]">
                        <span>Filtered total ({filteredExpenses.length})</span>
                        <span className="text-sm font-bold text-[#8B2838] tabular-nums">
                          {formatVnd(filteredSummary.total)}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 border-t border-[#173D32]/12 px-5 py-3.5 sm:px-7">
              <p className="text-xs text-[#49635A] tabular-nums">
                {expenses.length}/{MAX_EXPENSES_PER_DREAM} entries saved
              </p>
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="min-h-[42px] rounded-xl bg-[#173D32] px-5 text-xs font-semibold text-[#F8F0DF] hover:bg-[#102B23] disabled:opacity-60"
              >
                Done
              </button>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
};
