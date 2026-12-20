'use client';

import { useState, useCallback, useMemo } from 'react';
import {
  Plus,
  Trash2,
  X,
  Wallet,
  Receipt,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  CircleDollarSign,
  CalendarDays,
} from 'lucide-react';
import {
  fmtDate,
  TODAY,
  type Budget,
  type Expense,
  type Project,
} from '@/features/flowdeck/model';
import { dataColorStyle } from '@/features/flowdeck/model/palette';
import { SectionHeader, Avatar, useMemberDirectory } from '../ui';
import { selectClasses } from '../ui/styles';
import { cn } from '@/lib/utils';
import { useViewport } from '../../hooks/useViewport';
import { useAuth } from '../auth';
import { toast } from 'sonner';
import { formatNumber } from '@/shared/utils/format';
import { localDateString } from '@/shared/utils/date-only';

/* -------------------------------------------------------------------------- */
/*  Types                                                                     */
/* -------------------------------------------------------------------------- */

interface BudgetViewProps {
  budgets: Budget[];
  expenses: Expense[];
  projects: Record<string, Project>;
  currentProjectId: string | null;
  onAddBudget: (budget: Budget) => void;
  onUpdateBudget: (id: string, patch: Partial<Budget>) => void;
  onDeleteBudget: (id: string) => void;
  onAddExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
}

type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'NGN';

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  NGN: '₦',
};

const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'NGN'];

const EXPENSE_CATEGORIES = ['Travel', 'Software', 'Hardware', 'Marketing', 'Legal', 'Freelance', 'Other'] as const;

/* -------------------------------------------------------------------------- */
/*  Styles (migrated from inline style objects to Tailwind utilities)         */
/* -------------------------------------------------------------------------- */

/** Form label — repeated 8×, hoisted per the shared-constants rule. */
const FORM_LABEL = 'mb-1 block text-xs font-semibold text-muted-foreground';

/** Standard secondary/primary action buttons (radius 10, min-height 40). */
const BTN_SECONDARY =
  'min-h-10 cursor-pointer rounded-btn border border-border bg-card px-4.5 py-2.5 text-[13px] font-semibold text-muted-foreground';
const BTN_PRIMARY =
  'min-h-10 cursor-pointer rounded-btn border-0 bg-primary px-4.5 py-2.5 text-[13px] font-semibold text-white';

/** Neutral summary-card surface shared by three of the four KPI cards. */
const SUMMARY_CARD =
  'rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgba(0,0,0,0.04)]';

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

function fmtCurrency(amount: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] || '$';
  return `${symbol}${formatNumber(amount)}`;
}

/**
 * Budget bar palette — the >90 / >=75 thresholds pick from a closed 3-state
 * set, expressed as utility classes instead of hex values.
 */
function getBarColor(pct: number): { text: string; fill: string } {
  if (pct > 90) return { text: 'text-red', fill: 'bg-red' };
  if (pct >= 75) return { text: 'text-amber', fill: 'bg-amber' };
  return { text: 'text-green', fill: 'bg-green' };
}

/** Expense-category badge palette — closed enum → constant class pairs. */
const CATEGORY_BADGE_CLASSES: Record<string, string> = {
  Travel: 'text-teal bg-teal-soft',
  Software: 'text-purple bg-purple-soft',
  Hardware: 'text-red bg-red-soft',
  Marketing: 'text-accent-bright bg-accent',
  Legal: 'text-amber bg-amber-soft',
  Freelance: 'text-pink bg-pink-soft',
  Other: 'text-muted-foreground bg-muted',
};

function categoryBadgeClasses(cat: string): string {
  return CATEGORY_BADGE_CLASSES[cat] || CATEGORY_BADGE_CLASSES.Other;
}

/* -------------------------------------------------------------------------- */
/*  Main Component                                                            */
/* -------------------------------------------------------------------------- */

export function BudgetView({
  budgets,
  expenses,
  projects,
  currentProjectId,
  onAddBudget,
  onUpdateBudget,
  onDeleteBudget,
  onAddExpense,
  onDeleteExpense,
}: BudgetViewProps) {
  const { isMobile } = useViewport();
  // Real authenticated user identity — replaces the hard-coded
  // CURRENT_USER_ID fallback for newly-created expenses.
  const auth = useAuth();
  const myUserId = auth.user?.id ?? '';
  // Resolve expense creator ids to display names via the global
  // MemberDirectory (populated by `useProjectMembers` for every opened
  // project). Falls back to undefined for unknown ids.
  const { lookup: lookupMember } = useMemberDirectory();

  /* ---- State ---- */
  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [formName, setFormName] = useState('');
  const [formProjectId, setFormProjectId] = useState(currentProjectId || '');
  const [formTotal, setFormTotal] = useState('');
  const [formCurrency, setFormCurrency] = useState<CurrencyCode>('USD');
  const [formStart, setFormStart] = useState(localDateString(TODAY));
  const [formEnd, setFormEnd] = useState('');
  const [addingExpenseFor, setAddingExpenseFor] = useState<string | null>(null);
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState<string>('Other');
  const [expDate, setExpDate] = useState(localDateString(TODAY));
  const [expandedBudgets, setExpandedBudgets] = useState<Set<string>>(new Set());

  /* ---- Computed ---- */
  const filteredBudgets = useMemo(() => {
    if (currentProjectId) return budgets.filter(b => b.projectId === currentProjectId);
    return budgets;
  }, [budgets, currentProjectId]);

  // Total budget and spent across all (filtered) budgets
  const totalBudget = useMemo(() => filteredBudgets.reduce((s, b) => s + b.totalBudget, 0), [filteredBudgets]);
  const totalSpent = useMemo(
    () => filteredBudgets.reduce((s, b) => {
      const bExpenses = expenses.filter(e => e.budgetId === b.id);
      return s + bExpenses.reduce((es, e) => es + e.amount, 0);
    }, 0),
    [filteredBudgets, expenses]
  );
  const remaining = totalBudget - totalSpent;

  // Project options for form
  const projectOptions = useMemo(() => Object.values(projects), [projects]);

  /* ---- Handlers ---- */
  const handleAddBudget = useCallback(() => {
    if (!formName.trim()) { toast.error('Budget name is required'); return; }
    if (!formProjectId) { toast.error('Please select a project'); return; }
    if (!formTotal || Number(formTotal) <= 0) { toast.error('Enter a valid budget amount'); return; }
    if (!formEnd) { toast.error('End date is required'); return; }

    const newBudget: Budget = {
      id: `bgt-${Date.now()}`,
      projectId: formProjectId,
      name: formName.trim(),
      totalBudget: Number(formTotal),
      spent: 0,
      currency: formCurrency,
      startDate: formStart,
      endDate: formEnd,
      createdAt: TODAY.toISOString(),
    };
    onAddBudget(newBudget);
    setFormName('');
    setFormProjectId(currentProjectId || '');
    setFormTotal('');
    setFormCurrency('USD');
    setFormStart(localDateString(TODAY));
    setFormEnd('');
    setShowBudgetForm(false);
    // Success/failure toasts come from the page once the server answers;
    // an optimistic toast here contradicted a later failure.
  }, [formName, formProjectId, formTotal, formCurrency, formStart, formEnd, currentProjectId, onAddBudget]);

  const handleDeleteBudget = useCallback((id: string) => {
    onDeleteBudget(id);
    // Success/failure toasts come from the page once the server answers;
    // an optimistic toast here contradicted a later failure.
  }, [onDeleteBudget]);

  const handleAddExpense = useCallback((budgetId: string) => {
    const budget = budgets.find(b => b.id === budgetId);
    if (!budget) return;
    if (!expDesc.trim()) { toast.error('Expense description is required'); return; }
    if (!expAmount || Number(expAmount) <= 0) { toast.error('Enter a valid amount'); return; }

    const newExpense: Expense = {
      id: `exp-${Date.now()}`,
      budgetId,
      projectId: budget.projectId,
      description: expDesc.trim(),
      amount: Number(expAmount),
      category: expCategory,
      date: expDate,
      createdBy: myUserId,
      createdAt: TODAY.toISOString(),
    };
    onAddExpense(newExpense);

    // Update budget spent
    const bExpenses = expenses.filter(e => e.budgetId === budgetId);
    const newSpent = bExpenses.reduce((s, e) => s + e.amount, 0) + Number(expAmount);
    onUpdateBudget(budgetId, { spent: newSpent });

    setExpDesc('');
    setExpAmount('');
    setExpCategory('Other');
    setExpDate(localDateString(TODAY));
    setAddingExpenseFor(null);
    // Success/failure toasts come from the page once the server answers;
    // an optimistic toast here contradicted a later failure.
  }, [expDesc, expAmount, expCategory, expDate, budgets, expenses, onAddExpense, onUpdateBudget, myUserId]);

  const handleDeleteExpense = useCallback((expenseId: string, budgetId: string) => {
    const expense = expenses.find(e => e.id === expenseId);
    onDeleteExpense(expenseId);

    // Recalculate budget spent
    const bExpenses = expenses.filter(e => e.budgetId === budgetId && e.id !== expenseId);
    const newSpent = bExpenses.reduce((s, e) => s + e.amount, 0);
    onUpdateBudget(budgetId, { spent: newSpent });
    // Success/failure toasts come from the page once the server answers;
    // an optimistic toast here contradicted a later failure.
  }, [expenses, onDeleteExpense, onUpdateBudget]);

  const toggleExpand = useCallback((id: string) => {
    setExpandedBudgets(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  /* ---- Render ---- */
  return (
    <div className={cn('mx-auto w-full max-w-[960px]', isMobile ? 'p-4' : 'p-6')}>
      {/* Header */}
      <SectionHeader
        title="Budget & Expenses"
        subtitle="Track project budgets and expenses"
        right={
          <button
            onClick={() => setShowBudgetForm(f => !f)}
            className={cn(
              'flex min-h-10 cursor-pointer items-center gap-1.5 rounded-btn border-0 font-semibold whitespace-nowrap text-white',
              showBudgetForm ? 'bg-sidebar' : 'bg-primary',
              isMobile ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-[13px]',
            )}
          >
            {showBudgetForm ? <X size={15} /> : <Plus size={15} />}
            {showBudgetForm ? 'Cancel' : 'Add Budget'}
          </button>
        }
      />

      {/* Summary cards */}
      <div className={cn('mb-5 grid', isMobile ? 'grid-cols-2 gap-2' : 'grid-cols-4 gap-3')}>
        <div className={cn(SUMMARY_CARD, isMobile ? 'px-3.5 py-3' : 'px-4.5 py-4')}>
          <div className="flex items-center justify-between">
            <span className={cn('font-semibold text-muted-foreground', isMobile ? 'text-[10.5px]' : 'text-xs')}>Total Budget</span>
            <Wallet size={isMobile ? 14 : 16} className="text-primary" />
          </div>
          <div className={cn('mt-1 font-bold text-foreground', isMobile ? 'text-[20px]' : 'text-2xl')}>
            {fmtCurrency(totalBudget, 'USD')}
          </div>
        </div>

        <div className={cn(SUMMARY_CARD, isMobile ? 'px-3.5 py-3' : 'px-4.5 py-4')}>
          <div className="flex items-center justify-between">
            <span className={cn('font-semibold text-muted-foreground', isMobile ? 'text-[10.5px]' : 'text-xs')}>Total Spent</span>
            <Receipt size={isMobile ? 14 : 16} className="text-amber" />
          </div>
          <div className={cn('mt-1 font-bold text-foreground', isMobile ? 'text-[20px]' : 'text-2xl')}>
            {fmtCurrency(totalSpent, 'USD')}
          </div>
        </div>

        <div className={cn(
          'rounded-2xl border',
          remaining >= 0 ? 'border-green/15 bg-green-soft' : 'border-red/15 bg-red-soft',
          isMobile ? 'px-3.5 py-3' : 'px-4.5 py-4',
        )}>
          <div className="flex items-center justify-between">
            <span className={cn('font-semibold text-muted-foreground', isMobile ? 'text-[10.5px]' : 'text-xs')}>Remaining</span>
            <TrendingUp size={isMobile ? 14 : 16} className={remaining >= 0 ? 'text-green' : 'text-red'} />
          </div>
          <div className={cn('mt-1 font-bold', isMobile ? 'text-[20px]' : 'text-2xl', remaining >= 0 ? 'text-green' : 'text-red')}>
            {remaining < 0 ? '-' : ''}{fmtCurrency(Math.abs(remaining), 'USD')}
          </div>
        </div>

        <div className={cn(SUMMARY_CARD, isMobile ? 'px-3.5 py-3' : 'px-4.5 py-4')}>
          <div className="flex items-center justify-between">
            <span className={cn('font-semibold text-muted-foreground', isMobile ? 'text-[10.5px]' : 'text-xs')}>Active Budgets</span>
            <CircleDollarSign size={isMobile ? 14 : 16} className="text-teal" />
          </div>
          <div className={cn('mt-1 font-bold text-foreground', isMobile ? 'text-[20px]' : 'text-2xl')}>
            {filteredBudgets.length}
          </div>
        </div>
      </div>

      {/* Add Budget Form */}
      {showBudgetForm && (
        <div className={cn(
          'mb-5 rounded-2xl border-2 border-primary bg-card shadow-[0_2px_8px_rgba(254,128,41,0.08)]',
          isMobile ? 'p-3.5' : 'p-5',
        )}>
          <div className={cn('mb-3.5 font-bold text-foreground', isMobile ? 'text-sm' : 'text-[15px]')}>
            New Budget
          </div>
          <div className="flex flex-col gap-3">
            <div>
              <label className={FORM_LABEL}>Budget Name</label>
              <input value={formName} onChange={e => setFormName(e.target.value)} placeholder="e.g. Q4 Marketing Budget" className={selectClasses} />
            </div>

            <div className={cn('grid gap-3', isMobile ? 'grid-cols-1' : 'grid-cols-2')}>
              <div>
                <label className={FORM_LABEL}>Project</label>
                <select value={formProjectId} onChange={e => setFormProjectId(e.target.value)} className={cn(selectClasses, 'cursor-pointer')}>
                  <option value="">Select project...</option>
                  {projectOptions.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={FORM_LABEL}>Currency</label>
                <select value={formCurrency} onChange={e => setFormCurrency(e.target.value as CurrencyCode)} className={cn(selectClasses, 'cursor-pointer')}>
                  {CURRENCIES.map(c => (
                    <option key={c} value={c}>{c} ({CURRENCY_SYMBOLS[c]})</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={FORM_LABEL}>Total Budget</label>
              <input type="number" value={formTotal} onChange={e => setFormTotal(e.target.value)} placeholder="10000" min="0" className={selectClasses} />
            </div>

            <div className={cn('grid gap-3', isMobile ? 'grid-cols-1' : 'grid-cols-2')}>
              <div>
                <label className={FORM_LABEL}>Start Date</label>
                <input type="date" value={formStart} onChange={e => setFormStart(e.target.value)} className={selectClasses} />
              </div>
              <div>
                <label className={FORM_LABEL}>End Date</label>
                <input type="date" value={formEnd} onChange={e => setFormEnd(e.target.value)} className={selectClasses} />
              </div>
            </div>

            <div className="mt-1 flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowBudgetForm(false);
                  setFormName(''); setFormProjectId(currentProjectId || '');
                  setFormTotal(''); setFormCurrency('USD');
                  setFormStart(localDateString(TODAY)); setFormEnd('');
                }}
                className={BTN_SECONDARY}
              >
                Cancel
              </button>
              <button
                onClick={handleAddBudget}
                className={BTN_PRIMARY}
              >
                Create Budget
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Budget List */}
      {filteredBudgets.length === 0 && !showBudgetForm ? (
        <div className={cn('flex flex-col items-center justify-center text-center', isMobile ? 'p-10' : 'p-15')}>
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Wallet size={26} className="text-ink-faint" />
          </div>
          <div className={cn('mb-1.5 font-bold text-foreground', isMobile ? 'text-[15px]' : 'text-[17px]')}>
            No budgets yet
          </div>
          <div className="max-w-[360px] text-[13px] leading-snug text-muted-foreground">
            Create your first budget to start tracking project expenses.
          </div>
          <button
            onClick={() => setShowBudgetForm(true)}
            className="mt-4 flex cursor-pointer items-center gap-1.5 rounded-btn border-0 bg-primary px-4.5 py-2.5 text-[13px] font-semibold text-white"
          >
            <Plus size={15} /> Create Budget
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {filteredBudgets.map(budget => {
            const project = projects[budget.projectId];
            const budgetExpenses = expenses.filter(e => e.budgetId === budget.id);
            const spent = budgetExpenses.reduce((s, e) => s + e.amount, 0);
            const pct = budget.totalBudget > 0 ? Math.min((spent / budget.totalBudget) * 100, 100) : 0;
            const barColor = getBarColor(pct);
            const isExpanded = expandedBudgets.has(budget.id);
            const isAddingExpense = addingExpenseFor === budget.id;

            return (
              <div key={budget.id} className={cn('rounded-2xl border border-border bg-card shadow-card', isMobile ? 'p-3.5' : 'p-4.5')}>
                {/* Top: project + name + delete */}
                <div className="mb-2.5 flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1">
                    <div className={cn('mb-1 font-bold leading-tight text-foreground', isMobile ? 'text-sm' : 'text-[15.5px]')}>
                      {budget.name}
                    </div>
                    {project && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="h-2 w-2 shrink-0 rounded-full bg-(--data-color)" style={dataColorStyle(project.color)} />
                        <span className="text-xs font-medium text-muted-foreground">{project.name}</span>
                        <span className="text-xs text-ink-faint">·</span>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <CalendarDays size={11} />
                          {fmtDate(budget.startDate)} – {fmtDate(budget.endDate)}
                        </span>
                        <span className="text-xs text-ink-faint">·</span>
                        <span className="text-xs font-semibold text-muted-foreground">{budget.currency}</span>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeleteBudget(budget.id)}
                    title="Delete budget"
                    className="flex min-h-9 shrink-0 cursor-pointer items-center justify-center rounded-btn border-0 bg-red-soft px-2.5 py-2 text-red"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* Progress bar + amounts */}
                <div className="mb-3">
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <span className={cn('font-bold', barColor.text, isMobile ? 'text-[13px]' : 'text-[14.5px]')}>
                      {fmtCurrency(spent, budget.currency)}
                    </span>
                    <span className={cn('text-muted-foreground', isMobile ? 'text-xs' : 'text-[13px]')}>
                      of {fmtCurrency(budget.totalBudget, budget.currency)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-[5px] bg-line-soft">
                    {/* dynamic % width computed from expense data */}
                    <div style={{ width: `${pct}%` }} className={cn('h-full rounded-[5px] transition-[width] duration-300', barColor.fill)} />
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[11px] text-muted-foreground">
                      {Math.round(pct)}% used
                    </span>
                    <span className={cn('text-[11px] font-semibold', barColor.text)}>
                      {fmtCurrency(Math.max(budget.totalBudget - spent, 0), budget.currency)} remaining
                    </span>
                  </div>
                </div>

                {/* Action row: Add Expense + Expand */}
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setAddingExpenseFor(isAddingExpense ? null : budget.id)}
                    className={cn(
                      'flex min-h-9 cursor-pointer items-center gap-1.5 rounded-btn border-0 px-3.5 py-[7px] text-xs font-semibold',
                      isAddingExpense ? 'bg-teal text-white' : 'bg-teal-soft text-teal',
                    )}
                  >
                    <Receipt size={14} />
                    {isAddingExpense ? 'Cancel' : 'Add Expense'}
                  </button>

                  {budgetExpenses.length > 0 && (
                    <button
                      onClick={() => toggleExpand(budget.id)}
                      className="flex min-h-9 cursor-pointer items-center gap-[5px] rounded-btn border border-border bg-transparent px-3.5 py-[7px] text-xs font-medium text-muted-foreground"
                    >
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      {budgetExpenses.length} expense{budgetExpenses.length !== 1 ? 's' : ''}
                    </button>
                  )}
                </div>

                {/* Add Expense Form */}
                {isAddingExpense && (
                  <div className={cn(
                    'mt-3.5 rounded-xl border border-teal/20 bg-teal-soft',
                    isMobile ? 'p-3' : 'p-4',
                  )}>
                    <div className="mb-2.5 text-[13px] font-bold text-foreground">
                      New Expense
                    </div>
                    <div className="flex flex-col gap-2.5">
                      <input
                        value={expDesc}
                        onChange={e => setExpDesc(e.target.value)}
                        placeholder="Description"
                        className={selectClasses}
                      />
                      <div className={cn('grid gap-2.5', isMobile ? 'grid-cols-2' : 'grid-cols-[2fr_1fr_1fr]')}>
                        <input
                          type="number"
                          value={expAmount}
                          onChange={e => setExpAmount(e.target.value)}
                          placeholder="Amount"
                          min="0"
                          className={selectClasses}
                        />
                        <select value={expCategory} onChange={e => setExpCategory(e.target.value)} className={cn(selectClasses, 'cursor-pointer')}>
                          {EXPENSE_CATEGORIES.map(c => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={expDate}
                          onChange={e => setExpDate(e.target.value)}
                          className={selectClasses}
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => { setAddingExpenseFor(null); setExpDesc(''); setExpAmount(''); setExpCategory('Other'); }}
                          className="min-h-[38px] cursor-pointer rounded-btn border border-border bg-card px-4 py-2 text-xs font-semibold text-muted-foreground"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleAddExpense(budget.id)}
                          disabled={!expDesc.trim() || !expAmount || Number(expAmount) <= 0}
                          className={cn(
                            'min-h-[38px] rounded-btn border-0 px-4 py-2 text-xs font-semibold text-white',
                            expDesc.trim() && expAmount && Number(expAmount) > 0 ? 'cursor-pointer bg-teal' : 'cursor-not-allowed bg-teal opacity-50',
                          )}
                        >
                          Add Expense
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Expense list (collapsible) */}
                {isExpanded && budgetExpenses.length > 0 && (
                  <div className="mt-3.5">
                    {budgetExpenses.length === 0 ? (
                      <div className="py-5 text-center text-[13px] text-muted-foreground">
                        No expenses recorded yet.
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {[...budgetExpenses].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(expense => {
                          const creator = lookupMember(expense.createdBy);
                          return (
                            <div key={expense.id} className="flex flex-wrap items-center gap-2.5 rounded-btn bg-muted px-3 py-2.5">
                              <div className={cn('min-w-0 flex-1', isMobile ? 'min-w-[120px]' : 'min-w-[200px]')}>
                                <div className="mb-[3px] text-[13px] font-semibold text-foreground">
                                  {expense.description}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={cn('rounded-md px-2 py-0.5 text-[10.5px] font-bold', categoryBadgeClasses(expense.category))}>
                                    {expense.category}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">
                                    {fmtDate(expense.date)}
                                  </span>
                                  {creator && (
                                    <div className="flex items-center gap-1">
                                      <Avatar id={creator.id} size={16} />
                                      <span className="text-[11px] text-muted-foreground">{creator.name}</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold text-foreground">
                                  {fmtCurrency(expense.amount, budget.currency)}
                                </span>
                                <button
                                  onClick={() => handleDeleteExpense(expense.id, budget.id)}
                                  title="Delete expense"
                                  className="flex min-h-8 cursor-pointer items-center justify-center rounded-lg border-0 bg-red-soft px-2 py-1.5 text-red"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
