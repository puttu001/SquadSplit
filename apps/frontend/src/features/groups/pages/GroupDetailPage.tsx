import { useEffect, useRef, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { groupsApi }    from '../groups.api';
import { expensesApi }  from '@features/expenses/expenses.api';
import { analyticsApi } from '@features/analytics/analytics.api';
import { friendsApi }   from '@features/friends/friends.api';
import { Avatar }       from '@components/ui';
import { formatCurrency } from '@utils/currency';
import { formatDateInput } from '@utils/date';
import { joinGroupRoom, leaveGroupRoom } from '@hooks/useSocket';
import { useAuthStore }  from '@store/auth.store';
import type { Expense, ExpenseCategory } from '@/types';

// ─── Category config ──────────────────────────────────────────────────────────
const CAT: Record<ExpenseCategory, { bg: string; color: string; path: string }> = {
  FOOD:          { bg: 'bg-orange-100', color: 'text-orange-600', path: 'M12 8a4 4 0 100 8 4 4 0 000-8zM3 12a9 9 0 1018 0 9 9 0 00-18 0zM2 2v5a2 2 0 002 2h1V2M4 9v13m16-20v20m0-20c-2 2-3 4-3 7h3' },
  GROCERY:       { bg: 'bg-green-100',  color: 'text-green-600',  path: 'M5 8h14l1 13H4L5 8zm2 0 2-5m8 5-2-5M4 12h16' },
  TRAVEL:        { bg: 'bg-blue-100',   color: 'text-blue-600',   path: 'M5 17h14l1-8a2 2 0 00-2-2H6a2 2 0 00-2 2l1 8zm0 0v3m14-3v3M7 20h2m6 0h2M4 12h16M7 7V4h10v3M7 14h.01M17 14h.01' },
  PETROL_FUEL:   { bg: 'bg-yellow-100', color: 'text-yellow-600', path: 'M5 21V4a2 2 0 012-2h7a2 2 0 012 2v17M5 21h11M8 6h5v5H8zM16 8h1l2 2v7a2 2 0 01-4 0v-3' },
  RENT:          { bg: 'bg-purple-100', color: 'text-purple-600', path: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6' },
  UTILITIES:     { bg: 'bg-teal-100',   color: 'text-teal-600',   path: 'M9 2v6m6-6v6M5 8h14v3a7 7 0 01-14 0V8zm7 10v4m-4 0h8' },
  ELECTRICITY:   { bg: 'bg-yellow-100', color: 'text-yellow-600', path: 'M13 10V3L4 14h7v7l9-11h-7z' },
  INTERNET:      { bg: 'bg-indigo-100', color: 'text-indigo-600', path: 'M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0' },
  SHOPPING:      { bg: 'bg-pink-100',   color: 'text-pink-600',   path: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z' },
  ENTERTAINMENT: { bg: 'bg-purple-100', color: 'text-purple-600', path: 'M4 5a2 2 0 012-2h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm4 0v2m0 4v2m0 4v2m8-14v2m0 4v2m0 4v2' },
  MEDICAL:       { bg: 'bg-red-100',    color: 'text-red-600',    path: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7V3z' },
  EDUCATION:     { bg: 'bg-blue-100',   color: 'text-blue-600',   path: 'M2 9l10-5 10 5-10 5L2 9zm4 2v5c3 3 9 3 12 0v-5m4-2v7' },
  PARTY:         { bg: 'bg-pink-100',   color: 'text-pink-600',   path: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z' },
  GIFTS:         { bg: 'bg-rose-100',   color: 'text-rose-600',   path: 'M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7' },
  SUBSCRIPTION:  { bg: 'bg-gray-100',   color: 'text-gray-600',   path: 'M20 7v5h-5M4 17v-5h5m-4-3a8 8 0 0113-2l2 2M4 15l2 2a8 8 0 0013-2' },
  MISCELLANEOUS: { bg: 'bg-gray-100',   color: 'text-gray-600',   path: 'M6 2h9l4 4v16H6a2 2 0 01-2-2V4a2 2 0 012-2zm9 0v5h5M8 11h8M8 15h8M8 19h5' },
};

function CategoryIcon({ category, size = 'md' }: { category: ExpenseCategory; size?: 'sm' | 'md' }) {
  const c   = CAT[category] ?? CAT.MISCELLANEOUS;
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';
  const ico = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div className={`${dim} ${c.bg} rounded-full flex items-center justify-center shrink-0`}>
      <svg className={`${ico} ${c.color}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={c.path} />
      </svg>
    </div>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface BalancesData {
  balances?:               Array<{ userId: string; amount: number }>;
  simplifiedTransactions?: Array<{ from: string; to: string; amount: number }>;
}

type Member = { id: string; userId: string; role: string; user: { id: string; name: string; avatarUrl?: string } };

const CATS: ExpenseCategory[] = [
  'FOOD','GROCERY','TRAVEL','PETROL_FUEL','RENT','UTILITIES','ELECTRICITY',
  'INTERNET','SHOPPING','ENTERTAINMENT','MEDICAL','EDUCATION','PARTY','GIFTS',
  'SUBSCRIPTION','MISCELLANEOUS',
];
const fmtLabel = (c: string) =>
  c.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (l) => l.toUpperCase());

// ─── Add Expense Modal ────────────────────────────────────────────────────────
function AddExpenseModal({
  open, onClose, groupId, members,
}: {
  open:    boolean;
  onClose: () => void;
  groupId: string;
  members: Member[];
}) {
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);

  const [description, setDescription]   = useState('');
  const [amount, setAmount]             = useState('');
  const [category, setCategory]         = useState<ExpenseCategory>('MISCELLANEOUS');
  const [date, setDate]                 = useState('');
  const [paidByUserId, setPaidByUserId] = useState('');
  const [splitAll, setSplitAll]         = useState(true);
  const [splitIds, setSplitIds]         = useState<Set<string>>(new Set());
  const [errs, setErrs]                     = useState<Record<string, string>>({});
  const [showPaidByMenu, setShowPaidByMenu] = useState(false);

  useEffect(() => {
    if (open) {
      setDescription('');
      setAmount('');
      setCategory('MISCELLANEOUS');
      setDate(formatDateInput(new Date()));
      setPaidByUserId(currentUser?.id ?? '');
      setSplitAll(true);
      setSplitIds(new Set(members.map((m) => m.userId)));
      setErrs({});
      setShowPaidByMenu(false);
    }
  }, [open, currentUser?.id, members]);

  const create = useMutation({
    mutationFn: (body: unknown) => expensesApi.create(body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', groupId] });
      queryClient.invalidateQueries({ queryKey: ['balances', groupId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Expense added!');
      onClose();
    },
    onError: () => toast.error('Failed to add expense'),
  });

  function validate() {
    const e: Record<string, string> = {};
    if (!description.trim())                      e.description = 'Description is required';
    else if (description.trim().length > 200)     e.description = 'Description too long (max 200 chars)';
    const amt = parseFloat(amount);
    if (!amount || isNaN(amt) || amt <= 0)        e.amount      = 'Enter a valid amount';
    if (!splitAll && splitIds.size === 0)         e.splits      = 'Select at least one person';
    return e;
  }

  function submit() {
    const validation = validate();
    if (Object.keys(validation).length > 0) { setErrs(validation); return; }
    const activeSplitIds = splitAll ? members.map((m) => m.userId) : [...splitIds];
    create.mutate({
      description: description.trim(),
      amount:      parseFloat(amount),
      category,
      date,
      groupId,
      paidByUserId,
      splitType:   'EQUAL',
      splits:      activeSplitIds.map((userId) => ({ userId })),
    });
  }

  if (!open) return null;

  const parsedAmt  = parseFloat(amount) || 0;
  const splitCount = splitAll ? members.length : splitIds.size;
  const perPerson  = splitCount > 0 ? parsedAmt / splitCount : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-md z-10 flex flex-col max-h-[92vh]">

        {/* ── Header ── */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
          <h2 className="text-base font-bold text-gray-900">Add Expense</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors"
          >
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* ── Scrollable body ── */}
        <div className="overflow-y-auto flex-1 px-5 py-5 flex flex-col gap-5">

          {/* Description */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Description</label>
            <input
              value={description}
              onChange={(e) => { setDescription(e.target.value); setErrs((p) => ({ ...p, description: '' })); }}
              placeholder="e.g. Dinner at restaurant"
              className={`w-full px-4 py-3 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 placeholder:text-gray-400 ${errs.description ? 'border-red-400' : 'border-gray-200'}`}
            />
            {errs.description && <p className="text-xs text-red-500">{errs.description}</p>}
          </div>

          {/* Amount */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Amount</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-700 font-bold text-lg select-none">₹</span>
              <input
                value={amount}
                onChange={(e) => { setAmount(e.target.value); setErrs((p) => ({ ...p, amount: '' })); }}
                type="number" step="0.01" min="0" placeholder="0.00"
                className={`w-full pl-9 pr-4 py-3.5 rounded-xl border text-xl font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 placeholder:text-gray-300 placeholder:font-normal ${errs.amount ? 'border-red-400' : 'border-gray-200'}`}
              />
            </div>
            {errs.amount && <p className="text-xs text-red-500">{errs.amount}</p>}
            {parsedAmt > 0 && splitCount > 0 && (
              <p className="text-xs text-gray-400">
                {formatCurrency(perPerson)} per person × {splitCount}
              </p>
            )}
          </div>

          {/* Paid by · Split — compact inline row */}
          <div className="flex items-center gap-2 flex-wrap">

            {/* Paid by [You ▾] */}
            <span className="text-sm text-gray-500">Paid by</span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowPaidByMenu((v) => !v)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-sm font-semibold text-teal-700 hover:bg-teal-100 transition-colors"
              >
                {paidByUserId === currentUser?.id
                  ? 'You'
                  : members.find((m) => m.userId === paidByUserId)?.user.name ?? 'You'}
                <svg className="w-3 h-3 opacity-60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {showPaidByMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowPaidByMenu(false)} />
                  <div className="absolute left-0 top-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-lg z-20 min-w-[140px] py-1 overflow-hidden">
                    {members.map((m) => {
                      const isYou      = m.userId === currentUser?.id;
                      const isSelected = paidByUserId === m.userId;
                      return (
                        <button
                          key={m.userId}
                          type="button"
                          onClick={() => { setPaidByUserId(m.userId); setShowPaidByMenu(false); }}
                          className={`flex items-center gap-2 w-full px-3.5 py-2.5 text-sm text-left transition-colors ${
                            isSelected ? 'bg-teal-50 text-teal-700 font-semibold' : 'text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          {isSelected && (
                            <svg className="w-3.5 h-3.5 text-teal-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                            </svg>
                          )}
                          <span className={isSelected ? '' : 'ml-5'}>{isYou ? 'You' : m.user.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <span className="text-gray-300 text-sm">·</span>

            {/* Split [Equally ▾] / [Custom ▾] */}
            <span className="text-sm text-gray-500">Split</span>
            <button
              type="button"
              onClick={() => {
                const next = !splitAll;
                setSplitAll(next);
                if (next) setSplitIds(new Set(members.map((m) => m.userId)));
                setErrs((p) => ({ ...p, splits: '' }));
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-sm font-semibold text-teal-700 hover:bg-teal-100 transition-colors"
            >
              {splitAll ? 'Equally' : 'Custom'}
              <svg className="w-3 h-3 opacity-60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          </div>

          {/* Custom member checkboxes (shown when split = Custom) */}
          {!splitAll && (
            <div className="flex flex-col gap-1.5">
              {errs.splits && <p className="text-xs text-red-500">{errs.splits}</p>}
              {members.map((m) => {
                const isYou     = m.userId === currentUser?.id;
                const isChecked = splitIds.has(m.userId);
                return (
                  <label
                    key={m.userId}
                    className={`flex items-center gap-3 px-3.5 py-3 rounded-xl border cursor-pointer transition-all select-none ${
                      isChecked ? 'border-teal-300 bg-teal-50' : 'border-gray-100 bg-white hover:border-gray-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        setSplitIds((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(m.userId);
                          else next.delete(m.userId);
                          return next;
                        });
                        setErrs((p) => ({ ...p, splits: '' }));
                      }}
                      className="w-4 h-4 rounded accent-teal-600 shrink-0"
                    />
                    <Avatar name={m.user.name} src={m.user.avatarUrl} size="xs" />
                    <span className="text-sm font-medium text-gray-900 flex-1 truncate">
                      {m.user.name}{isYou && <span className="text-gray-400 font-normal"> (You)</span>}
                    </span>
                    {isChecked && parsedAmt > 0 && splitIds.size > 0 && (
                      <span className="text-xs font-semibold text-teal-700 shrink-0">
                        {formatCurrency(parsedAmt / splitIds.size)}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          )}

          {/* Category + Date */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white text-gray-700"
              >
                {CATS.map((c) => <option key={c} value={c}>{fmtLabel(c)}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Date</label>
              <input
                value={date}
                onChange={(e) => setDate(e.target.value)}
                type="date"
                className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 text-gray-700"
              />
            </div>
          </div>

        </div>

        {/* ── Footer: submit ── */}
        <div className="px-5 py-4 border-t border-gray-100 shrink-0">
          <button
            type="button"
            onClick={submit}
            disabled={create.isPending}
            className="w-full bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-semibold py-3.5 rounded-xl transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {create.isPending ? (
              <>
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Adding…
              </>
            ) : (
              <>Add Expense{parsedAmt > 0 ? ` · ${formatCurrency(parsedAmt)}` : ''}</>
            )}
          </button>
        </div>

      </div>
    </div>
  );
}

function ExpenseDetailsModal({ expense, currentUserId, isAdmin, onClose, onUpdated, onDeleted }: {
  expense: Expense | null;
  currentUserId: string;
  isAdmin: boolean;
  onClose: () => void;
  onUpdated: (changes: Partial<Expense>) => void;
  onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('MISCELLANEOUS');
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!expense) return;
    setDescription(expense.description);
    setCategory(expense.category);
    setDate(formatDateInput(new Date(expense.date)));
    setAmount(String(Number(expense.amount)));
    setIsEditing(false);
    setError('');
  }, [expense]);

  const updateExpense = useMutation({
    mutationFn: ({ expenseId, ...body }: { expenseId: string; groupId: string; description: string; amount: number; category: ExpenseCategory; date: string }) =>
      expensesApi.update(expenseId, body),
    onSuccess: (_data, changes) => {
      queryClient.invalidateQueries({ queryKey: ['expenses', changes.groupId] });
      queryClient.invalidateQueries({ queryKey: ['balances', changes.groupId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      onUpdated(_data);
      setIsEditing(false);
      toast.success('Expense updated');
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Failed to update expense'),
  });

  const deleteExpense = useMutation({
    mutationFn: () => expensesApi.delete(expense!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', expense!.groupId] });
      queryClient.invalidateQueries({ queryKey: ['balances', expense!.groupId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success('Expense deleted');
      onDeleted();
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Failed to delete expense'),
  });

  if (!expense) return null;

  const displayedCategory = isEditing ? category : expense.category;
  const canEdit = isAdmin || expense.createdById === currentUserId || expense.paidById === currentUserId;
  const categoryStyle = CAT[displayedCategory] ?? CAT.MISCELLANEOUS;
  const dateLabel = new Date(expense.date).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'long', year: 'numeric',
  });

  function submitEdit() {
    if (!expense) return;
    if (!description.trim()) {
      setError('Description is required');
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter an amount greater than zero');
      return;
    }
    updateExpense.mutate({ expenseId: expense.id, groupId: expense.groupId, description: description.trim(), amount: parsedAmount, category, date });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <button type="button" aria-label="Close expense details" className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="expense-details-title" className="relative z-10 w-full sm:max-w-md max-h-[85vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl">
        <div className="p-4 border-b border-gray-100">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`w-6 h-6 rounded-full ${categoryStyle.bg} ${categoryStyle.color} flex items-center justify-center shrink-0`}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={categoryStyle.path} />
                </svg>
              </span>
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide truncate">{fmtLabel(displayedCategory)}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {!isEditing && canEdit && <button type="button" onClick={() => setIsEditing(true)} title="Edit expense" aria-label="Edit expense" className="w-8 h-8 rounded-full border border-gray-200 bg-white text-gray-500 hover:bg-gray-50 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15.232 5.232l3.536 3.536M4 20l4.5-1 10.268-10.268a2.5 2.5 0 00-3.536-3.536L4.964 15.464 4 20z" />
                </svg>
              </button>}
              {!isEditing && canEdit && <button type="button" onClick={() => { if (confirm(`Delete \"${expense.description}\"?`)) deleteExpense.mutate(); }} disabled={deleteExpense.isPending} title="Delete expense" aria-label="Delete expense" className="w-8 h-8 rounded-full border border-red-100 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-50 flex items-center justify-center">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M4 7h16M10 11v6m4-6v6M5 7l1 13h12l1-13M9 7V4h6v3" />
                </svg>
              </button>}
              <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center">
                <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>
          {!isEditing && <h2 id="expense-details-title" className="mt-2 text-base font-bold text-gray-900 break-words">{expense.description}</h2>}
        </div>

        <div className="p-4 flex flex-col gap-3">
          {isEditing ? (
            <>
              <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
                Description
                <input value={description} onChange={(event) => { setDescription(event.target.value); setError(''); }} maxLength={200} className="px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-500" />
              </label>
              {error && <p className="text-xs text-red-500">{error}</p>}
              <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
                Amount
                <input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => { setAmount(event.target.value); setError(''); }} className="px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-normal text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-500" />
              </label>
              <p className="text-xs text-gray-500">Split amounts will be recalculated using the existing split method.</p>
              <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
                Category
                <select value={category} onChange={(event) => setCategory(event.target.value as ExpenseCategory)} className="px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-normal text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-500">
                  {CATS.map((item) => <option key={item} value={item}>{fmtLabel(item)}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-gray-500">
                Date
                <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-normal text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-500" />
              </label>
            </>
          ) : (
            <>
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-xs font-medium text-gray-500">Total amount</p>
            <p className="mt-1 text-2xl font-bold text-gray-900 tabular-nums">{formatCurrency(Number(expense.amount))}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-gray-400">Paid by</p>
              <p className="mt-0.5 font-medium text-gray-800 truncate">{expense.paidBy?.name ?? 'Unknown'}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Added by</p>
              <p className="mt-0.5 font-medium text-gray-800 truncate">{expense.createdBy?.name ?? 'Unknown'}</p>
            </div>
            <div>
              <p className="text-xs text-gray-400">Date</p>
              <p className="mt-0.5 font-medium text-gray-800">{dateLabel}</p>
            </div>
            {expense.customTag && (
              <div>
                <p className="text-xs text-gray-400">Tag</p>
                <p className="mt-0.5 font-medium text-gray-800">{expense.customTag}</p>
              </div>
            )}
          </div>

          {expense.notes && (
            <div>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Notes</h3>
              <p className="mt-1 text-sm text-gray-700 whitespace-pre-wrap">{expense.notes}</p>
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold text-gray-800 mb-2">Split breakdown</h3>
            <div className="flex flex-col divide-y divide-gray-100">
              {expense.splits.map((split) => (
                <div key={split.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar name={split.user.name} src={split.user.avatarUrl} size="xs" />
                    <span className="text-sm text-gray-700 truncate">{split.user.name}</span>
                  </div>
                  <span className="text-sm font-semibold text-gray-800 tabular-nums shrink-0">{formatCurrency(Number(split.amount))}</span>
                </div>
              ))}
              {expense.splits.length === 0 && <p className="text-sm text-gray-400">No split details available.</p>}
            </div>
          </div>
            </>
          )}
        </div>

        {isEditing && (
          <div className="flex gap-3 px-4 pb-4">
            <button type="button" onClick={() => { setIsEditing(false); setError(''); }} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={submitEdit} disabled={updateExpense.isPending} className="flex-1 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-sm font-semibold text-white disabled:opacity-60">{updateExpense.isPending ? 'Saving…' : 'Save changes'}</button>
          </div>
        )}

      </div>
    </div>
  );
}

// ─── Invite Modal ─────────────────────────────────────────────────────────────
function InviteModal({
  open, onClose, inviteCode, groupId, memberUserIds,
}: {
  open: boolean; onClose: () => void; inviteCode: string;
  groupId: string; memberUserIds: string[];
}) {
  const queryClient = useQueryClient();
  const link = `${window.location.origin}/join/${inviteCode}`;
  const copy = () => { navigator.clipboard.writeText(link); toast.success('Invite link copied!'); };

  const { data: friends = [] } = useQuery({
    queryKey: ['friends'],
    queryFn:  friendsApi.list,
    enabled:  open,
  });

  const [adding, setAdding] = useState<Set<string>>(new Set());
  const [added,  setAdded]  = useState<Set<string>>(new Set());

  const notInGroup = friends.filter((f) => !memberUserIds.includes(f.id));

  async function addFriend(friendId: string) {
    setAdding((s) => new Set(s).add(friendId));
    try {
      await groupsApi.addMember(groupId, friendId);
      setAdded((s) => new Set(s).add(friendId));
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      toast.success('Friend added to group!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to add friend');
    } finally {
      setAdding((s) => { const n = new Set(s); n.delete(friendId); return n; });
    }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-sm z-10 flex flex-col max-h-[85vh]">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 shrink-0">
          <h2 className="text-lg font-bold text-gray-900">Invite Members</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 flex flex-col gap-5">

          {/* ── Add friends directly ── */}
          {notInGroup.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Add from friends</p>
              <div className="flex flex-col gap-2">
                {notInGroup.map((f) => {
                  const isAdded   = added.has(f.id);
                  const isAdding  = adding.has(f.id);
                  return (
                    <div key={f.id} className="flex items-center gap-3 py-1">
                      <Avatar name={f.name} src={f.avatarUrl ?? undefined} size="sm" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-gray-900 truncate">{f.name}</p>
                        {f.username && <p className="text-xs text-gray-400">@{f.username}</p>}
                      </div>
                      <button
                        disabled={isAdded || isAdding}
                        onClick={() => addFriend(f.id)}
                        className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          isAdded
                            ? 'bg-gray-100 text-gray-400 cursor-default'
                            : 'bg-teal-600 hover:bg-teal-700 text-white'
                        }`}
                      >
                        {isAdded ? (
                          <><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                          </svg>Added</>
                        ) : isAdding ? '…' : (
                          <><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
                          </svg>Add</>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Divider ── */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-100" /></div>
            <div className="relative flex justify-center">
              <span className="bg-white px-3 text-xs text-gray-400">or share invite link</span>
            </div>
          </div>

          {/* ── Invite link ── */}
          <div>
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 mb-3">
              <p className="text-xs text-gray-600 flex-1 truncate">{link}</p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={copy}
                className="flex-1 bg-teal-600 hover:bg-teal-700 text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                Copy Link
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Join my group on SquadSplit!\n${link}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm text-white transition-colors"
                style={{ backgroundColor: '#25D366' }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1da851')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#25D366')}
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                WhatsApp
              </a>
            </div>
            <div className="mt-3 p-3 bg-teal-50 rounded-xl border border-teal-100">
              <p className="text-xs text-teal-700 font-medium">Invite code: <span className="font-bold tracking-widest">{inviteCode}</span></p>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

// ─── Members Modal ────────────────────────────────────────────────────────────
function MembersModal({
  open, onClose, members, currentUserId, isAdmin, onRemoveMember, removingUserId,
}: {
  open:          boolean;
  onClose:       () => void;
  members:       { id: string; userId: string; role: string; user: { id: string; name: string; avatarUrl?: string } }[];
  currentUserId: string;
  isAdmin:       boolean;
  onRemoveMember: (userId: string, name: string) => void;
  removingUserId: string | null;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-sm z-10 max-h-[70vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-gray-100 shrink-0">
          <h2 className="text-base font-bold text-gray-900">Members ({members.length})</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="overflow-y-auto p-4 flex flex-col divide-y divide-gray-50">
          {members.map((m) => {
            const isYou   = m.userId === currentUserId;
            const isMemberAdmin = m.role === 'ADMIN';
            return (
              <div key={m.id} className="flex items-center gap-3 py-3">
                <Avatar name={m.user.name} src={m.user.avatarUrl} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {m.user.name}{isYou ? <span className="text-gray-400 font-normal"> (You)</span> : ''}
                  </p>
                  {isMemberAdmin && <p className="text-xs text-teal-600 font-medium">Admin</p>}
                </div>
                {isAdmin && !isYou && (
                  <button
                    type="button"
                    disabled={removingUserId === m.userId}
                    onClick={() => onRemoveMember(m.userId, m.user.name)}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    aria-label={`Remove ${m.user.name} from group`}
                  >
                    {removingUserId === m.userId ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Edit Group Modal ─────────────────────────────────────────────────────────
function EditGroupModal({
  open, onClose, group,
}: {
  open:    boolean;
  onClose: () => void;
  group:   { id: string; name: string; description?: string | null; imageUrl?: string | null };
}) {
  const queryClient  = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName]         = useState('');
  const [desc, setDesc]         = useState('');
  const [preview, setPreview]   = useState<string | null>(null);
  const [imageFile, setFile]    = useState<File | null>(null);

  useEffect(() => {
    if (open) {
      setName(group.name);
      setDesc(group.description ?? '');
      setPreview(null);
      setFile(null);
    }
  }, [open, group]);

  const saveInfo = useMutation({
    mutationFn: (data: { name: string; description: string }) =>
      groupsApi.update(group.id, data),
    onError: () => toast.error('Failed to update group'),
  });

  const saveImage = useMutation({
    mutationFn: (file: File) => groupsApi.uploadImage(group.id, file),
    onError: () => toast.error('Failed to upload group image'),
  });

  async function handleSave() {
    if (!name.trim()) return;
    try {
      await saveInfo.mutateAsync({ name: name.trim(), description: desc.trim() });
      if (imageFile) await saveImage.mutateAsync(imageFile);
      queryClient.invalidateQueries({ queryKey: ['group', group.id] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Group updated');
      onClose();
    } catch {}
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFile(file);
    setPreview(URL.createObjectURL(file));
  }

  const isPending = saveInfo.isPending || saveImage.isPending;

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-sm z-10 flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 shrink-0">
          <h2 className="text-base font-bold text-gray-900">Edit Group</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-colors">
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 flex flex-col gap-5">

          {/* ── Group image ── */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <div className="w-24 h-24 rounded-2xl overflow-hidden bg-gradient-to-br from-teal-400 to-teal-600 flex items-center justify-center">
                {preview || group.imageUrl
                  ? <img src={preview ?? group.imageUrl!} alt="Group" className="w-full h-full object-cover" />
                  : <span className="text-3xl">{group.name.match(/\p{Emoji_Presentation}|\p{Extended_Pictographic}/u)?.[0] ?? '🏷️'}</span>
                }
              </div>
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 w-8 h-8 bg-teal-600 hover:bg-teal-700 rounded-full flex items-center justify-center shadow-md border-2 border-white transition-colors"
              >
                <svg className="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
            </div>
            <p className="text-xs text-gray-400">Tap the camera to change group photo</p>
          </div>

          {/* ── Name ── */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Group Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter group name"
              maxLength={60}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white"
            />
          </div>

          {/* ── Description ── */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Description <span className="normal-case font-normal text-gray-400">(optional)</span></label>
            <textarea
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="What's this group for?"
              maxLength={200}
              rows={3}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white resize-none"
            />
            <p className="text-xs text-gray-400 text-right">{desc.length}/200</p>
          </div>

        </div>

        {/* Footer */}
        <div className="p-5 border-t border-gray-100 shrink-0 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isPending || !name.trim()}
            className="flex-1 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {isPending ? (
              <><svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>Saving…</>
            ) : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── More Options Modal ───────────────────────────────────────────────────────
function MoreOptionsModal({
  open, onClose, isAdmin, isSettled, onLeave, onArchive, onEdit, onManageMembers, onToggleSettle,
}: {
  open:           boolean;
  onClose:        () => void;
  isAdmin:        boolean;
  isSettled:      boolean;
  onLeave:        () => void;
  onArchive:      () => void;
  onEdit:         () => void;
  onManageMembers: () => void;
  onToggleSettle: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl w-full sm:max-w-xs z-10">
        <div className="p-2">
          {/* Edit Group */}
          <button
            disabled={!isAdmin}
            className="flex items-center gap-3 w-full px-4 py-3.5 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            onClick={onEdit}
          >
            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Edit Group{!isAdmin && <span className="ml-auto text-[10px] text-gray-400">Admin only</span>}
          </button>

          {isAdmin && (
            <button
              className="flex items-center gap-3 w-full px-4 py-3.5 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              onClick={onManageMembers}
            >
              <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Manage Members
            </button>
          )}

          {/* Settle Up — admin only */}
          <button
            disabled={!isAdmin}
            className="flex items-center gap-3 w-full px-4 py-3.5 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            onClick={() => { onClose(); onToggleSettle(); }}
          >
            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={isSettled
                ? 'M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z'
                : 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z'
              } />
            </svg>
            {isSettled ? 'Mark as Active' : 'Mark as Settled'}
            {!isAdmin && <span className="ml-auto text-[10px] text-gray-400">Admin only</span>}
          </button>

          <div className="mx-4 border-t border-gray-100" />

          {/* Leave Group */}
          <button
            className="flex items-center gap-3 w-full px-4 py-3.5 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
            onClick={() => { onClose(); if (confirm('Leave this group?')) onLeave(); }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Leave Group
          </button>

          {isAdmin && (
            <button
              className="flex items-center gap-3 w-full px-4 py-3.5 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
              onClick={() => { onClose(); if (confirm('Archive this group?')) onArchive(); }}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8l1 12a2 2 0 002 2h8a2 2 0 002-2L19 8m-9 4v4m4-4v4" />
              </svg>
              Archive Group
            </button>
          )}
        </div>
        <div className="p-2 border-t border-gray-100">
          <button
            onClick={onClose}
            className="w-full py-3 rounded-xl text-sm font-semibold text-gray-500 hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Simplified View Modal ────────────────────────────────────────────────────
function SimplifiedViewModal({
  open, onClose, balancesData, members, currentUserId,
}: {
  open:          boolean;
  onClose:       () => void;
  balancesData?: BalancesData;
  members:       { userId: string; user: { name: string; avatarUrl?: string } }[];
  currentUserId: string;
}) {
  if (!open) return null;
  const txns      = balancesData?.simplifiedTransactions ?? [];
  const memberMap = Object.fromEntries(members.map((m) => [m.userId, m.user]));

  const myTxns    = txns.filter((t) => t.from === currentUserId || t.to === currentUserId);
  const otherTxns = txns.filter((t) => t.from !== currentUserId && t.to !== currentUserId);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-md z-10 max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-gray-100 shrink-0">
          <div>
            <h2 className="text-base font-bold text-gray-900">Simplified View</h2>
            <p className="text-xs text-gray-400 mt-0.5">Minimum transfers to clear all debts</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="overflow-y-auto p-5 flex flex-col gap-4">
          {txns.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="w-14 h-14 bg-teal-50 rounded-2xl flex items-center justify-center mb-3">
                <svg className="w-7 h-7 text-teal-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <p className="text-sm font-bold text-gray-700">All clear! 🎉</p>
              <p className="text-xs text-gray-400 mt-1">No outstanding balances in this group</p>
            </div>
          ) : (
            <>
              {/* Your transactions highlighted */}
              {myTxns.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Your settlements</p>
                  <div className="flex flex-col gap-2">
                    {myTxns.map((t, i) => {
                      const fromUser  = memberMap[t.from];
                      const toUser    = memberMap[t.to];
                      const isYouFrom = t.from === currentUserId;
                      return (
                        <div key={i} className={`flex items-center gap-3 p-3.5 rounded-xl border ${isYouFrom ? 'bg-red-50 border-red-100' : 'bg-green-50 border-green-100'}`}>
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isYouFrom ? 'bg-red-100' : 'bg-green-100'}`}>
                            <svg className={`w-4 h-4 ${isYouFrom ? 'text-red-500' : 'text-green-500'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={isYouFrom ? 'M7 11l5-5m0 0l5 5m-5-5v12' : 'M17 13l-5 5m0 0l-5-5m5 5V6'} />
                            </svg>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-900">
                              {isYouFrom ? (
                                <>You pay <span className="text-green-700">{toUser?.name ?? t.to}</span></>
                              ) : (
                                <><span className="text-red-700">{fromUser?.name ?? t.from}</span> pays you</>
                              )}
                            </p>
                          </div>
                          <span className={`text-sm font-bold shrink-0 ${isYouFrom ? 'text-red-600' : 'text-green-600'}`}>
                            {formatCurrency(Number(t.amount))}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Other members' transactions */}
              {otherTxns.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-2">Between others</p>
                  <div className="flex flex-col gap-2">
                    {otherTxns.map((t, i) => {
                      const fromUser = memberMap[t.from];
                      const toUser   = memberMap[t.to];
                      return (
                        <div key={i} className="flex items-center gap-3 p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                          <Avatar name={fromUser?.name ?? t.from} src={fromUser?.avatarUrl} size="sm" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-gray-700">
                              <span className="font-medium">{fromUser?.name ?? t.from}</span>
                              <svg className="inline w-3.5 h-3.5 mx-1.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                              </svg>
                              <span className="font-medium">{toUser?.name ?? t.to}</span>
                            </p>
                          </div>
                          <span className="text-sm font-bold text-gray-700 shrink-0">{formatCurrency(Number(t.amount))}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Compact stat card ────────────────────────────────────────────────────────
function StatCard({ label, value, variant, className = '' }: { label: string; value: string; variant: 'neutral' | 'owe' | 'owed'; className?: string }) {
  const cfg = {
    neutral: { val: 'text-gray-900', icon: '' },
    owe:     { val: 'text-red-500', icon: 'M7 17L17 7M17 7H7M17 7v10' },
    owed:    { val: 'text-green-600', icon: 'M17 7L7 17M7 17h10M7 17V7' },
  }[variant];

  return (
    <div className={`min-w-0 bg-white rounded-xl border border-gray-100 shadow-sm p-2.5 sm:p-4 flex flex-col items-start gap-1 ${className}`}>
      <div className="min-w-0 w-full">
        <p className="text-[10px] sm:text-sm text-gray-500 font-medium leading-tight text-center truncate">{label}</p>
        <div className={`flex items-center justify-center gap-1 text-xs sm:text-lg font-bold tabular-nums leading-tight mt-1 ${cfg.val}`}>
          {cfg.icon && (
            <svg className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d={cfg.icon} />
            </svg>
          )}
          <span className="truncate">{value}</span>
        </div>
      </div>
    </div>
  );
}

function GroupAnalysis({ expenses }: { expenses: Expense[] }) {
  const chartColors = ['#0d9488', '#6366f1', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6'];
  const categoryTotals = new Map<ExpenseCategory, number>();
  const memberTotals = new Map<string, { name: string; avatarUrl?: string; amount: number }>();

  expenses.forEach((expense) => {
    categoryTotals.set(expense.category, (categoryTotals.get(expense.category) ?? 0) + Number(expense.amount));
    const payer = memberTotals.get(expense.paidById) ?? {
      name: expense.paidBy?.name ?? 'Unknown',
      avatarUrl: expense.paidBy?.avatarUrl,
      amount: 0,
    };
    payer.amount += Number(expense.amount);
    memberTotals.set(expense.paidById, payer);
  });

  const totalSpend = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const categories = [...categoryTotals.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);
  const visibleCategories = categories.slice(0, 5);
  if (categories.length > 5) {
    visibleCategories.push({
      category: 'MISCELLANEOUS',
      amount: categories.slice(5).reduce((sum, item) => sum + item.amount, 0),
    });
  }
  const membersBySpend = [...memberTotals.entries()]
    .map(([id, member]) => ({ id, ...member }))
    .sort((a, b) => b.amount - a.amount);

  const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const latestExpenseDate = expenses.reduce<Date | null>((latest, expense) => {
    const date = new Date(expense.date);
    return !latest || date > latest ? date : latest;
  }, null);
  const trendEnd = latestExpenseDate ?? new Date();
  const dailyTrend = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(trendEnd);
    date.setDate(date.getDate() - (6 - index));
    const key = dayKey(date);
    const amount = expenses.reduce((sum, expense) =>
      dayKey(new Date(expense.date)) === key ? sum + Number(expense.amount) : sum, 0);
    return { date, amount };
  });
  const highestDaySpend = Math.max(...dailyTrend.map((day) => day.amount), 0);
  const topTransactions = [...expenses].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 5);

  if (expenses.length === 0) {
    return <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center text-sm text-gray-500">Add expenses to see group analysis.</div>;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900">Category wise spend</h2>
        <div className="mt-3 flex items-center gap-3">
          <svg viewBox="0 0 120 120" className="w-32 h-32 shrink-0" role="img" aria-label="Category spending pie chart">
            {visibleCategories.map((item, index) => {
              const circumference = 2 * Math.PI * 42;
              const segmentLength = totalSpend > 0 ? (item.amount / totalSpend) * circumference : 0;
              const offset = visibleCategories.slice(0, index).reduce((sum, previous) => sum + (previous.amount / totalSpend) * circumference, 0);
              return (
                <circle
                  key={`${item.category}-${index}`}
                  cx="60" cy="60" r="42" fill="none"
                  stroke={chartColors[index % chartColors.length]}
                  strokeWidth="24"
                  strokeDasharray={`${segmentLength} ${circumference - segmentLength}`}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 60 60)"
                />
              );
            })}
            <text x="60" y="57" textAnchor="middle" className="fill-gray-400" fontSize="7">TOTAL</text>
            <text x="60" y="68" textAnchor="middle" className="fill-gray-900" fontSize="9" fontWeight="700">{formatCurrency(totalSpend)}</text>
          </svg>
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            {visibleCategories.map((item, index) => (
              <div key={`${item.category}-${index}`} className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                <span className="text-[10px] text-gray-600 truncate flex-1">{categories.length > 5 && index === 5 ? 'Other' : fmtLabel(item.category)}</span>
                <span className="text-[10px] font-semibold text-gray-800 tabular-nums shrink-0">{formatCurrency(item.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900">Paid by each member</h2>
        <div className="mt-3 flex flex-col gap-3">
          {membersBySpend.map((member, index) => (
            <div key={member.id} className="flex items-center gap-2">
              <Avatar name={member.name} src={member.avatarUrl} size="xs" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-gray-700 truncate">{member.name}</span>
                  <span className="text-xs font-semibold text-gray-900 tabular-nums shrink-0">{formatCurrency(member.amount)}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${totalSpend > 0 ? (member.amount / totalSpend) * 100 : 0}%`, backgroundColor: chartColors[index % chartColors.length] }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900">Daily spend trend <span className="font-normal text-gray-400">(7 days)</span></h2>
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {dailyTrend.map(({ date, amount }) => (
            <div key={dayKey(date)} className="flex flex-col items-center gap-1 min-w-0">
              <span className="w-full text-center text-[9px] text-gray-400 truncate" title={formatCurrency(amount)}>{amount > 0 ? formatCurrency(amount) : '—'}</span>
              <div className="h-24 w-full flex items-end justify-center">
                <div className={`w-full max-w-6 rounded-t-md ${amount > 0 ? 'bg-teal-500' : 'bg-gray-100'}`} style={{ height: amount > 0 && highestDaySpend > 0 ? `${Math.max((amount / highestDaySpend) * 100, 5)}%` : '3px' }} />
              </div>
              <span className="text-[9px] font-medium text-gray-500">{date.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-bold text-gray-900">Top 5 transactions</h2>
        <div className="mt-2 divide-y divide-gray-100">
          {topTransactions.map((expense) => (
            <div key={expense.id} className="flex items-center gap-2 py-2.5">
              <CategoryIcon category={expense.category} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-gray-800 truncate">{expense.description}</p>
                <p className="text-[10px] text-gray-400 truncate">{expense.paidBy?.name ?? 'Unknown'} · {new Date(expense.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</p>
              </div>
              <span className="text-xs font-bold text-gray-900 tabular-nums shrink-0">{formatCurrency(Number(expense.amount))}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ─── Cover gradient ───────────────────────────────────────────────────────────
const COVER_GRADIENTS = [
  'from-blue-400 to-cyan-600',
  'from-violet-400 to-purple-600',
  'from-amber-400 to-orange-500',
  'from-rose-400 to-pink-600',
  'from-teal-400 to-emerald-600',
];
function groupGradient(id: string) {
  return COVER_GRADIENTS[id.charCodeAt(0) % COVER_GRADIENTS.length];
}

// ─── Main page ─────────────────────────────────────────────────────────────────
export default function GroupDetailPage() {
  const { groupId = '' } = useParams();
  const navigate         = useNavigate();
  const queryClient      = useQueryClient();
  const user             = useAuthStore((s) => s.user);
  const currentUserId    = user?.id ?? '';

  const [showAddExpense,   setShowAddExpense]   = useState(false);
  const [showInvite,       setShowInvite]       = useState(false);
  const [showMembers,      setShowMembers]      = useState(false);
  const [showMore,         setShowMore]         = useState(false);
  const [showSimplified,   setShowSimplified]   = useState(false);
  const [showEdit,         setShowEdit]         = useState(false);
  const [selectedExpense,  setSelectedExpense]  = useState<Expense | null>(null);
  const [activeGroupTab,   setActiveGroupTab]   = useState<'expenses' | 'analysis'>('expenses');

  useEffect(() => {
    joinGroupRoom(groupId);
    return () => leaveGroupRoom(groupId);
  }, [groupId]);

  const { data: group, isLoading: loadingGroup, error: groupError } = useQuery({
    queryKey:  ['group', groupId],
    queryFn:   () => groupsApi.getOne(groupId),
    enabled:   !!groupId,
    retry:     1,
    staleTime: 30_000,
  });

  const { data: expenseData } = useQuery({
    queryKey: ['expenses', groupId],
    queryFn:  () => expensesApi.listByGroup(groupId, { limit: 50 }),
    enabled:  !!groupId,
  });

  const { data: balancesData } = useQuery<BalancesData>({
    queryKey: ['balances', groupId],
    queryFn:  () => analyticsApi.getGroupBalances(groupId),
    enabled:  !!groupId,
  });

  const leaveGroup = useMutation({
    mutationFn: () => groupsApi.leave(groupId),
    onSuccess:  () => { queryClient.invalidateQueries({ queryKey: ['groups'] }); navigate('/groups'); },
    onError:    () => toast.error('Failed to leave group'),
  });

  const archiveGroup = useMutation({
    mutationFn: () => groupsApi.archive(groupId),
    onSuccess:  () => { queryClient.invalidateQueries({ queryKey: ['groups'] }); navigate('/groups'); },
    onError:    () => toast.error('Failed to archive group'),
  });

  const toggleSettle = useMutation({
    mutationFn: () => groupsApi.toggleSettle(groupId),
    onSuccess:  (data) => {
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['balances', groupId] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(data.isSettled ? 'Group marked as settled' : 'Group marked as active');
    },
    onError: () => toast.error('Failed to update group status'),
  });

  const removeMember = useMutation({
    mutationFn: (userId: string) => groupsApi.removeMember(groupId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['balances', groupId] });
      queryClient.invalidateQueries({ queryKey: ['expenses', groupId] });
      toast.success('Member removed from group');
    },
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Failed to remove member'),
  });

  if (loadingGroup) {
    return (
      <div className="flex flex-col gap-4 max-w-6xl mx-auto animate-pulse">
        <div className="h-5 w-28 bg-gray-200 rounded-lg" />
        <div className="h-24 bg-gray-200 rounded-2xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1,2,3,4].map(n => <div key={n} className="h-14 bg-gray-200 rounded-xl" />)}
        </div>
        <div className="h-64 bg-gray-200 rounded-2xl" />
      </div>
    );
  }
  if (groupError || !group) {
    return (
      <div className="max-w-6xl mx-auto flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center">
          <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <div className="text-center">
          <p className="text-base font-semibold text-gray-800">Group not found</p>
          <p className="text-sm text-gray-500 mt-1">You may not be a member, or the group no longer exists.</p>
        </div>
        <Link to="/groups" className="flex items-center gap-2 text-sm font-semibold text-teal-600 hover:text-teal-700 transition-colors mt-1">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Groups
        </Link>
      </div>
    );
  }

  const expenses        = expenseData?.expenses ?? [];
  const members         = group.members;
  const isAdmin         = members.find((m) => m.userId === currentUserId)?.role === 'ADMIN';
  const isSettled       = group.isSettled ?? false;
  const gradient        = groupGradient(group.id);
  const groupTotalSpend = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const yourTotalSpend  = expenses.filter((e) => e.paidById === currentUserId).reduce((s, e) => s + Number(e.amount), 0);
  const userBalance     = balancesData?.balances?.find((b) => b.userId === currentUserId)?.amount ?? 0;

  return (
    <>
      {/* Modals */}
      <AddExpenseModal    open={showAddExpense}  onClose={() => setShowAddExpense(false)}  groupId={groupId} members={members} />
      <InviteModal        open={showInvite}      onClose={() => setShowInvite(false)}      inviteCode={group.inviteCode} groupId={groupId} memberUserIds={members.map((m) => m.userId)} />
      <MembersModal       open={showMembers}     onClose={() => setShowMembers(false)}     members={members} currentUserId={currentUserId} isAdmin={isAdmin} onRemoveMember={(userId, name) => { if (confirm(`Remove ${name} from this group?`)) removeMember.mutate(userId); }} removingUserId={removeMember.isPending ? removeMember.variables ?? null : null} />
      <SimplifiedViewModal open={showSimplified} onClose={() => setShowSimplified(false)}  balancesData={balancesData} members={members} currentUserId={currentUserId} />
      <MoreOptionsModal   open={showMore}        onClose={() => setShowMore(false)}        isAdmin={isAdmin} isSettled={isSettled} onLeave={() => leaveGroup.mutate()} onArchive={() => archiveGroup.mutate()} onEdit={() => { setShowMore(false); setShowEdit(true); }} onManageMembers={() => { setShowMore(false); setShowMembers(true); }} onToggleSettle={() => toggleSettle.mutate()} />
      <EditGroupModal     open={showEdit}        onClose={() => setShowEdit(false)}        group={group} />
      <ExpenseDetailsModal
        expense={selectedExpense}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        onClose={() => setSelectedExpense(null)}
        onUpdated={(changes) => setSelectedExpense((current) => current ? { ...current, ...changes } : current)}
        onDeleted={() => setSelectedExpense(null)}
      />

      <div className="max-w-6xl mx-auto flex flex-col gap-3 sm:gap-4">

        {/* ── Back link (desktop) ── */}
        <Link
          to="/groups"
          className="hidden sm:inline-flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-gray-800 transition-colors w-fit"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Groups
        </Link>

        {/* ── Group header card ── */}
        <div className={`relative isolate overflow-hidden rounded-2xl border border-gray-200 shadow-sm p-4 sm:p-5 bg-gradient-to-br ${gradient}`}>
          {group.imageUrl && <img src={group.imageUrl} alt="" className="absolute inset-0 z-0 w-full h-full object-cover" />}
          <div className="absolute inset-0 z-10 bg-gradient-to-r from-gray-950/80 via-gray-900/65 to-gray-900/35" />
          <div className="relative z-20">
          <div className="flex items-center gap-3">
            {/* Info */}
            <div className="flex-1 min-w-0">
              {/* Mobile: back arrow inline */}
              <div className="flex items-center gap-1.5 mb-0.5">
                <button onClick={() => navigate('/groups')} aria-label="Back to groups" className="sm:hidden text-white/80 hover:text-white shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <h1 className="text-base sm:text-lg font-bold text-white truncate">{group.name}</h1>
                <span className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  isSettled
                    ? 'bg-green-50 text-green-700 border-green-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}>
                  {isSettled ? 'Settled' : 'Active'}
                </span>
              </div>
              <p className="text-xs text-white/80 truncate">
                {members.length} member{members.length !== 1 ? 's' : ''}
                {group.createdAt && (
                  <> · {new Date(group.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</>
                )}
              </p>
              {group.description && (
                <p className="text-xs text-white/80 mt-0.5 truncate">{group.description}</p>
              )}
            </div>

            {/* Desktop actions */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                onClick={() => setShowInvite(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-full border border-white/70 bg-black/20 hover:bg-black/35 text-sm font-medium text-white transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                </svg>
                Invite
              </button>
              <button
                onClick={() => setShowMore(true)}
                aria-label="More group options"
                className="w-10 h-10 rounded-full border-2 border-white/80 bg-black/20 hover:bg-black/35 flex items-center justify-center transition-colors"
              >
                <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z" />
                </svg>
              </button>
            </div>
          </div>

          {/* Mobile: quick action bar */}
          <div className="sm:hidden grid grid-cols-4 gap-1 mt-4 pt-3 border-t border-white/25">
            {[
              { label: 'Invite',     icon: 'M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z',                                                                                                                                            action: () => setShowInvite(true)     },
              { label: 'Simplified', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',                        action: () => setShowSimplified(true) },
              { label: 'Members',    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',                action: () => setShowMembers(true)    },
              { label: 'More',       icon: 'M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z',                                                                                                  action: () => setShowMore(true)       },
            ].map(({ label, icon, action }) => (
              <button
                key={label}
                onClick={action}
                className="flex flex-col items-center gap-1.5 py-1.5 text-white/90 hover:text-white transition-colors"
              >
                <div className="w-10 h-10 bg-black/20 hover:bg-black/35 border-2 border-white/80 rounded-full flex items-center justify-center transition-colors">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} />
                  </svg>
                </div>
                <span className="text-[10px] font-medium">{label}</span>
              </button>
            ))}
          </div>
          </div>
        </div>

        {/* ── Stat cards ── */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <StatCard label="Group Total" value={formatCurrency(groupTotalSpend)} variant="neutral" />
          <StatCard label="Your Spend"  value={formatCurrency(yourTotalSpend)}  variant="neutral" />
          <StatCard
            label={userBalance > 0 ? "You're Owed" : userBalance < 0 ? 'You Owe' : 'All Settled'}
            value={formatCurrency(Math.abs(userBalance))}
            variant={userBalance > 0 ? 'owed' : userBalance < 0 ? 'owe' : 'neutral'}
          />
        </div>

        {/* Group detail tabs */}
        <div role="tablist" aria-label="Group details" className="-mt-2 grid grid-cols-3 border-b border-gray-200">
          <button
            type="button"
            role="tab"
            aria-selected={activeGroupTab === 'expenses'}
            onClick={() => setActiveGroupTab('expenses')}
            className={`py-3 text-sm sm:text-base ${activeGroupTab === 'expenses' ? '-mb-px border-b-2 border-teal-600 font-semibold text-teal-700' : 'font-medium text-gray-500'}`}
          >
            Expenses
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeGroupTab === 'analysis'}
            onClick={() => setActiveGroupTab('analysis')}
            className={`py-3 text-sm sm:text-base ${activeGroupTab === 'analysis' ? '-mb-px border-b-2 border-teal-600 font-semibold text-teal-700' : 'font-medium text-gray-500'}`}
          >
            Analysis
          </button>
          <button
            type="button"
            role="tab"
            aria-selected="false"
            className="py-3 text-sm sm:text-base font-medium text-gray-500"
          >
            Notes
          </button>
        </div>

        {activeGroupTab === 'analysis' ? (
          <GroupAnalysis expenses={expenses} />
        ) : (
        /* ── Expenses ── */
        <div>
          <div className="flex items-center justify-between mb-0.5">
            <h2 className="text-base font-bold text-gray-900">
              Expenses{expenses.length > 0 ? ` (${expenses.length})` : ''}
            </h2>
            <button
              onClick={() => setShowAddExpense(true)}
              className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold px-3.5 py-2 rounded-xl transition-colors shadow-sm shadow-teal-600/20"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              Add
            </button>
          </div>

          {expenses.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center justify-center py-16">
              <div className="w-14 h-14 bg-gray-100 rounded-2xl flex items-center justify-center mb-3">
                <svg className="w-7 h-7 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <p className="text-sm font-semibold text-gray-600">No expenses yet</p>
              <p className="text-xs text-gray-400 mt-1">Add the first expense for this group</p>
            </div>
          ) : (() => {
            // Group expenses by "Month Year"
            const groups: { label: string; items: typeof expenses }[] = [];
            for (const e of expenses) {
              const label = new Date(e.date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
              const last  = groups[groups.length - 1];
              if (last && last.label === label) last.items.push(e);
              else groups.push({ label, items: [e] });
            }
            return (
              <div className="flex flex-col gap-2 sm:gap-3">
                {groups.map((group) => (
                  <div key={group.label} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    {/* Month header */}
                    <div className="px-4 py-1.5 bg-gray-50 border-b border-gray-100">
                      <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">{group.label}</span>
                    </div>

                    <div className="divide-y divide-gray-50">
                      {group.items.map((e) => {
                        const isYouPaid  = e.paidById === currentUserId;
                        const paidByName = isYouPaid ? 'You' : (e.paidBy?.name ?? '');
                        const userSplit  = e.splits?.find((s) => s.userId === currentUserId);

                        // Determine label + amount
                        let lentBorrowed: 'lent' | 'borrowed' | null = null;
                        let userAmount = 0;
                        if (userSplit) {
                          if (isYouPaid) {
                            const lent = Number(e.amount) - Number(userSplit.amount);
                            if (lent > 0.005) { lentBorrowed = 'lent'; userAmount = lent; }
                          } else {
                            if (Number(userSplit.amount) > 0.005) { lentBorrowed = 'borrowed'; userAmount = Number(userSplit.amount); }
                          }
                        }

                        // Date parts
                        const d     = new Date(e.date);
                        const mon   = d.toLocaleDateString('en-IN', { month: 'short' });
                        const day   = d.getDate().toString().padStart(2, '0');

                        return (
                          <button
                            key={e.id}
                            type="button"
                            aria-label={`View expense details for ${e.description}`}
                            onClick={() => setSelectedExpense(e)}
                            className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-gray-50/60 transition-colors"
                          >

                            {/* Date column */}
                            <div className="flex flex-col items-center w-7 shrink-0 text-center">
                              <span className="text-[9px] font-semibold text-gray-400 uppercase leading-none">{mon}</span>
                              <span className="text-sm font-bold text-gray-700 leading-tight">{day}</span>
                            </div>

                            {/* Category icon */}
                            <CategoryIcon category={e.category} size="sm" />

                            {/* Description + payer */}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-semibold text-gray-900 truncate">{e.description}</p>
                              <p className="text-xs text-gray-400 mt-0.5 truncate">
                                {paidByName} paid {formatCurrency(Number(e.amount))}
                              </p>
                            </div>

                            {/* You lent / you borrowed */}
                            {lentBorrowed ? (
                              <div className="flex flex-col items-end shrink-0 min-w-[72px]">
                                <span className="text-[10px] text-gray-400 leading-none mb-0.5">
                                  {lentBorrowed === 'lent' ? 'you lent' : 'you borrowed'}
                                </span>
                                <span className={`text-sm font-bold tabular-nums ${lentBorrowed === 'lent' ? 'text-green-600' : 'text-red-500'}`}>
                                  {formatCurrency(userAmount)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[10px] text-gray-300 shrink-0">not involved</span>
                            )}

                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
        )}

      </div>
    </>
  );
}
