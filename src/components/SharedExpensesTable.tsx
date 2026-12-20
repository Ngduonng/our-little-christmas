import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { getFriendlyErrorMessage } from '../lib/firebase';
import { updateSharedDreamExpenses } from '../lib/firestoreService';
import {
  EXPENSE_BENEFICIARIES,
  type ExpenseBeneficiary,
  type PartnerLabel,
  type SharedDream,
} from '../types/models';
import {
  aggregateSharedDreamExpenses,
  filterDreamExpenses,
  summarizeDreamExpenses,
  type FlattenedDreamExpense,
} from '../utils/dreamExpenses';
import { formatDisplayDate, formatVnd } from '../utils/wishbook';
import { useToast } from './ToastProvider';

interface SharedExpensesTableProps {
  dreams: SharedDream[];
  himName: string;
  herName: string;
  onOpenDreamLedger: (dream: SharedDream) => void;
}

export const SharedExpensesTable: React.FC<SharedExpensesTableProps> = ({
  dreams,
  himName,
  herName,
  onOpenDreamLedger,
}) => {
  const { showToast } = useToast();
  const [paidByFilter, setPaidByFilter] = useState<PartnerLabel | 'All'>('All');
  const [forFilter, setForFilter] = useState<ExpenseBeneficiary | 'All'>('All');
  const [dreamFilter, setDreamFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  const activeDreams = useMemo(
    () => dreams.filter((d) => d.status === 'Planned' || d.status === 'Completed'),
    [dreams]
  );

  const aggregated = useMemo(() => aggregateSharedDreamExpenses(dreams), [dreams]);

  const filteredEntries = useMemo(
    () =>
      filterDreamExpenses(aggregated.entries, {
        paidBy: paidByFilter,
        forWhom: forFilter,
        dreamId: dreamFilter,
        search,
      }),
    [aggregated.entries, paidByFilter, forFilter, dreamFilter, search]
  );

  const filteredSummary = useMemo(
    () => summarizeDreamExpenses(filteredEntries),
    [filteredEntries]
  );

  const himLabel = himName && himName !== 'Him' ? `Him · ${himName}` : 'Him';
  const herLabel = herName && herName !== 'Her' ? `Her · ${herName}` : 'Her';

  const labelForPayer = (payer: PartnerLabel) => (payer === 'Him' ? himLabel : herLabel);
  const labelForBeneficiary = (target: ExpenseBeneficiary) => {
    if (target === 'Him') return 'His';
    if (target === 'Her') return 'Her';
    return 'Both';
  };

  const findDream = (dreamId: string) => dreams.find((d) => d.id === dreamId) ?? null;

  const handleDeleteEntry = async (entry: FlattenedDreamExpense) => {
    const dream = findDream(entry.dreamId);
    if (!dream) return;
    setDeletingKey(`${entry.dreamId}:${entry.id}`);
    try {
      const nextList = dream.expenses.filter((item) => item.id !== entry.id);
      await updateSharedDreamExpenses(dream.id, nextList);
      showToast(`Removed expense "${entry.title}".`);
    } catch (err) {
      showToast(getFriendlyErrorMessage(err), 'error');
    } finally {
      setDeletingKey(null);
    }
  };

  const handleQuickAddExpense = () => {
    if (dreamFilter !== 'All') {
      const selected = findDream(dreamFilter);
      if (selected) {
        onOpenDreamLedger(selected);
        return;
      }
    }
    const firstPlanned = activeDreams.find((d) => d.status === 'Planned') ?? activeDreams[0];
    if (firstPlanned) {
      onOpenDreamLedger(firstPlanned);
    }
  };

  if (activeDreams.length === 0) {
    return (
      <div className="paper-card rounded-3xl p-8 text-center sm:p-10">
        <Wallet className="mx-auto h-9 w-9 text-[#8B2838]" />
        <h2 className="font-serif-editorial mt-4 text-2xl font-semibold text-[#173D32]">
          No Planned or Completed dreams yet.
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-[#49635A]">
          Move any dream from Wishlist to Planned to start recording individual expenses for Him and
          Her in this ledger.
        </p>
      </div>
    );
  }

  return (
    <section className="paper-card overflow-hidden rounded-2xl" aria-label="Combined expense ledger">
      {/* Toolbar */}
      <div className="space-y-4 border-b border-[#173D32]/12 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-serif-editorial text-2xl font-semibold text-[#173D32]">
              All Shared Expenses
            </h2>
            <p className="mt-0.5 text-xs text-[#49635A]">
              Every recorded expense across your Planned and Completed dreams.
            </p>
          </div>
          <button
            type="button"
            onClick={handleQuickAddExpense}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#173D32] px-4 text-xs font-semibold text-[#F8F0DF] hover:bg-[#102B23] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 text-[#D5B56E]" />
            Log Expense
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#49635A]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expense or dream..."
              aria-label="Search shared expenses"
              className="min-h-[40px] w-full rounded-xl border border-[#173D32]/15 bg-white py-1.5 pr-3 pl-9 text-sm text-[#173D32]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by dream"
              value={dreamFilter}
              onChange={(e) => setDreamFilter(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[#173D32]/15 bg-white px-3 text-xs font-medium text-[#173D32]"
            >
              <option value="All">All Dreams ({activeDreams.length})</option>
              {activeDreams.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.status})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 md:col-span-5 md:justify-end">
            {(['All', 'Him', 'Her'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPaidByFilter(p)}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  paidByFilter === p
                    ? 'bg-[#173D32] text-[#F8F0DF]'
                    : 'bg-[#173D32]/6 text-[#49635A] hover:bg-[#173D32]/12 hover:text-[#173D32]'
                }`}
              >
                {p === 'All' ? 'All payers' : p === 'Him' ? himLabel : herLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-[#49635A]">Spent for:</span>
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

      {/* Table Body */}
      {filteredEntries.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="font-serif-editorial text-xl font-medium text-[#173D32]">
            {aggregated.entries.length === 0
              ? 'No itemized expenses recorded yet.'
              : 'No expenses match your current filters.'}
          </p>
          <p className="mt-1 text-xs text-[#49635A]">
            {aggregated.entries.length === 0
              ? 'Click “Log Expense” to start recording spending items for Him and Her.'
              : 'Reset one of the filters to view all items.'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#173D32]/12 bg-[#173D32]/[0.025] text-xs font-semibold text-[#49635A]">
                  <th className="py-3 pl-6 pr-4">Item</th>
                  <th className="py-3 pr-4">Dream</th>
                  <th className="py-3 pr-4">Paid by</th>
                  <th className="py-3 pr-4">For</th>
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4 text-right">Amount (₫)</th>
                  <th className="py-3 pr-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#173D32]/10">
                {filteredEntries.map((entry) => {
                  const rowKey = `${entry.dreamId}:${entry.id}`;
                  const dreamObj = findDream(entry.dreamId);
                  return (
                    <tr key={rowKey} className="transition-colors hover:bg-[#173D32]/[0.03]">
                      <td className="py-3.5 pl-6 pr-4">
                        <p className="font-medium text-[#173D32]">{entry.title}</p>
                        {entry.note ? (
                          <p className="mt-0.5 text-xs text-[#49635A]">{entry.note}</p>
                        ) : null}
                      </td>
                      <td className="py-3.5 pr-4">
                        {dreamObj ? (
                          <button
                            type="button"
                            onClick={() => onOpenDreamLedger(dreamObj)}
                            className="text-left text-xs font-medium text-[#173D32] underline-offset-2 hover:text-[#8B2838] hover:underline"
                          >
                            {entry.dreamTitle}
                          </button>
                        ) : (
                          <span className="text-xs text-[#49635A]">{entry.dreamTitle}</span>
                        )}
                        <span className="block text-[11px] text-[#49635A]">{entry.dreamStatus}</span>
                      </td>
                      <td className="py-3.5 pr-4 text-xs font-semibold whitespace-nowrap">
                        <span
                          className={entry.paidBy === 'Him' ? 'text-[#173D32]' : 'text-[#8B2838]'}
                        >
                          {labelForPayer(entry.paidBy)}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#49635A] whitespace-nowrap">
                        {labelForBeneficiary(entry.forWhom)}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#49635A] tabular-nums whitespace-nowrap">
                        {entry.date ? formatDisplayDate(entry.date) : '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-right text-sm font-semibold text-[#173D32] tabular-nums whitespace-nowrap">
                        {formatVnd(entry.amount)}
                      </td>
                      <td className="py-3.5 pr-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {dreamObj ? (
                            <button
                              type="button"
                              onClick={() => onOpenDreamLedger(dreamObj)}
                              aria-label={`Manage "${entry.title}" in ${entry.dreamTitle}`}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-[#49635A] hover:bg-[#173D32]/10 hover:text-[#173D32]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={deletingKey === rowKey}
                            onClick={() => handleDeleteEntry(entry)}
                            aria-label={`Delete expense "${entry.title}"`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#8B2838] hover:bg-[#8B2838]/10 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-[#173D32]/20 bg-[#173D32]/[0.025] text-xs font-semibold text-[#173D32]">
                  <td className="py-3.5 pl-6 pr-4" colSpan={5}>
                    {filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'}
                    <span className="ml-3 font-normal text-[#49635A] tabular-nums">
                      {himLabel}: {formatVnd(filteredSummary.paidByHim)} · {herLabel}:{' '}
                      {formatVnd(filteredSummary.paidByHer)} · For His:{' '}
                      {formatVnd(filteredSummary.forHim)} · For Her:{' '}
                      {formatVnd(filteredSummary.forHer)}
                    </span>
                  </td>
                  <td className="py-3.5 pr-4 text-right text-sm font-bold text-[#8B2838] tabular-nums whitespace-nowrap">
                    {formatVnd(filteredSummary.total)}
                  </td>
                  <td className="pr-6" />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Mobile Stacked List */}
          <div className="divide-y divide-[#173D32]/10 md:hidden">
            {filteredEntries.map((entry) => {
              const rowKey = `${entry.dreamId}:${entry.id}`;
              const dreamObj = findDream(entry.dreamId);
              return (
                <div key={rowKey} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-[#173D32]">{entry.title}</p>
                      <p className="mt-0.5 text-xs text-[#49635A]">
                        {entry.dreamTitle} · {entry.dreamStatus}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#49635A]">
                        <span
                          className={`font-semibold ${
                            entry.paidBy === 'Him' ? 'text-[#173D32]' : 'text-[#8B2838]'
                          }`}
                        >
                          Paid by {labelForPayer(entry.paidBy)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>For {labelForBeneficiary(entry.forWhom)}</span>
                        {entry.date ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{formatDisplayDate(entry.date)}</span>
                          </>
                        ) : null}
                      </p>
                      {entry.note ? (
                        <p className="mt-1 text-xs text-[#49635A]">{entry.note}</p>
                      ) : null}
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-[#173D32] tabular-nums">
                      {formatVnd(entry.amount)}
                    </p>
                  </div>
                  <div className="mt-2.5 flex items-center justify-end gap-2">
                    {dreamObj ? (
                      <button
                        type="button"
                        onClick={() => onOpenDreamLedger(dreamObj)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#173D32] hover:bg-[#173D32]/8"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Open ledger
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={deletingKey === rowKey}
                      onClick={() => handleDeleteEntry(entry)}
                      aria-label={`Delete expense "${entry.title}"`}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#8B2838] hover:bg-[#8B2838]/10 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
            <div className="flex items-center justify-between bg-[#173D32]/[0.025] px-5 py-3.5 text-xs font-semibold text-[#173D32]">
              <span>Total ({filteredEntries.length})</span>
              <span className="text-sm font-bold text-[#8B2838] tabular-nums">
                {formatVnd(filteredSummary.total)}
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
