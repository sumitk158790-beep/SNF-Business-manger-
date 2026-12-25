import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Scale,
  Share2,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  BRAND_ASSETS,
  BRAND_INFO,
  formatINR,
} from '../data/mockData';
import {
  EXPENSE_CATEGORIES,
  type AuditLogRecord,
  type CompanySettings,
  type CustomerRecord,
  type EmployeeRecord,
  type ExpenseCategory,
  type ExpenseRecord,
  type FishStockItem,
  type InvoiceRecord,
  type PaymentRecord,
  type PurchaseRecord,
  type StockUnit,
  type SupplierRecord,
  type UserRole,
} from '../types/snf';
import {
  BottomSheet,
  InvoiceLogoMark,
  MobileAppBar,
  SectionTitle,
} from '../components/common/PhoneUI';
import { useAuth } from '../context/AuthContext';
import { updateUserPreferences } from '../lib/snfService';
import {
  computeCompleteReport,
  getLocalIsoDate,
  type ReportPeriod,
} from '../lib/financeMath';
import { exportReportExcel, exportReportPdf } from '../lib/reportExport';

export function ExpenseManagementScreen({
  expenses,
  onAddExpense,
  onUpdateExpense,
  onBack,
  onShowToast,
}: {
  expenses: ExpenseRecord[];
  onAddExpense: (e: {
    title: string;
    description?: string;
    category: ExpenseCategory;
    amount: number;
    expenseDate: string;
    paidTo: string;
    mode: ExpenseRecord['mode'];
  }) => Promise<void>;
  onUpdateExpense: (
    expenseId: string,
    next: {
      title: string;
      description?: string;
      category: ExpenseCategory;
      amount: number;
      expenseDate: string;
      paidTo: string;
      mode: ExpenseRecord['mode'];
    }
  ) => Promise<void>;
  onBack: () => void;
  onShowToast: (msg: string) => void;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>('All');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(getLocalIsoDate());
  const [category, setCategory] = useState<ExpenseCategory>('Ice');
  const [mode, setMode] = useState<ExpenseRecord['mode']>('Cash');

  const filterTabs: ('All' | ExpenseCategory)[] = ['All', ...EXPENSE_CATEGORIES];
  const visible =
    categoryFilter === 'All'
      ? expenses
      : expenses.filter((e) => e.category === categoryFilter);
  const total = visible.reduce((sum, e) => sum + e.amount, 0);

  const openAddSheet = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setPaidTo('');
    setAmount('');
    setExpenseDate(getLocalIsoDate());
    setCategory('Ice');
    setMode('Cash');
    setSheetOpen(true);
  };

  const openEditSheet = (exp: ExpenseRecord) => {
    setEditing(exp);
    setTitle(exp.title);
    setDescription(exp.description || '');
    setPaidTo(exp.paidTo);
    setAmount(String(exp.amount));
    setExpenseDate(exp.expenseDate || getLocalIsoDate());
    setCategory(exp.category);
    setMode(exp.mode);
    setSheetOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      onShowToast('Enter a valid expense title and amount greater than ₹0.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        category,
        amount: numeric,
        expenseDate: expenseDate || getLocalIsoDate(),
        paidTo: paidTo.trim() || 'Vendor',
        mode,
      };
      if (editing) {
        await onUpdateExpense(editing.id, payload);
        onShowToast('Expense updated & logged to audit history.');
      } else {
        await onAddExpense(payload);
        onShowToast('Expense saved to Cloud Firestore.');
      }
      setSheetOpen(false);
      setEditing(null);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="Expense Management"
        subtitle="Admin only · Audit-tracked edits"
        onBack={onBack}
        rightAction={
          <button
            type="button"
            onClick={openAddSheet}
            className="h-9 px-3 rounded-lg bg-[#0B1B36] text-[#EAD08B] text-[12px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        <div className="rounded-2xl bg-[#0B1B36] text-white p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11.5px] text-slate-300">
              {categoryFilter === 'All' ? 'Total recorded expenses' : `${categoryFilter} expenses`}
            </p>
            <p className="mt-1 text-[26px] font-bold font-mono tabular-nums text-[#EAD08B] leading-none">
              {formatINR(total)}
            </p>
          </div>
          <span className="text-[11.5px] text-slate-300 shrink-0">{visible.length} entries</span>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {filterTabs.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#154090] text-white'
                  : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <p className="text-[11px] text-slate-500 flex items-center gap-1.5 px-0.5">
          <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span>Admin can correct expenses; every change is logged in Audit History. Deletion is blocked.</span>
        </p>

        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
          {visible.length === 0 ? (
            <p className="px-4 py-10 text-center text-[12.5px] text-slate-500">
              No expense entries logged for this category yet.
            </p>
          ) : (
            visible.map((exp) => (
              <div key={exp.id} className="p-4 flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-bold text-[#0B1B36] truncate">{exp.title}</p>
                  <p className="mt-0.5 text-[11.5px] text-slate-600">
                    {exp.category} · {exp.paidTo}
                  </p>
                  {exp.description ? (
                    <p className="mt-1 text-[11px] text-slate-500 leading-snug">{exp.description}</p>
                  ) : null}
                  <p className="mt-1 text-[11px] text-slate-400 font-mono">
                    {exp.expenseDate || exp.date} · {exp.mode}
                    {exp.updatedAt ? ' · Edited' : ''}
                  </p>
                </div>
                <div className="text-right shrink-0 space-y-1.5">
                  <p className="text-[14px] font-bold font-mono tabular-nums text-[#0B1B36]">
                    {formatINR(exp.amount)}
                  </p>
                  <button
                    type="button"
                    onClick={() => openEditSheet(exp)}
                    aria-label={`Edit ${exp.title}`}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#154090] hover:underline"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <BottomSheet
        open={sheetOpen}
        title={editing ? 'Edit / Correct Expense' : 'Log Daily Expense'}
        onClose={() => setSheetOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Expense Title</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Block Ice Supply"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1500"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-[13.5px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full h-11 px-2.5 rounded-xl border border-slate-300 font-mono text-[12.5px] outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-[13px] outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Payment Method</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as ExpenseRecord['mode'])}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-[13px] outline-none"
              >
                <option>Cash</option>
                <option>UPI</option>
                <option>Bank Transfer</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Paid To</label>
            <input
              type="text"
              maxLength={80}
              value={paidTo}
              onChange={(e) => setPaidTo(e.target.value)}
              placeholder="e.g., Polar Ice Plant"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Description / Note</label>
            <input
              type="text"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional note or correction reason"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13px]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{saving ? 'Saving...' : editing ? 'Save Correction' : 'Save Expense'}</span>
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

type ReportTab = 'pnl' | 'sales' | 'stock' | 'parties' | 'staff' | 'audit';

export function ReportsScreen({
  customers,
  suppliers,
  stock,
  invoices,
  purchases,
  payments,
  expenses,
  auditLogs,
  onBack,
  onShowToast,
}: {
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  stock: FishStockItem[];
  invoices: InvoiceRecord[];
  purchases: PurchaseRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  auditLogs: AuditLogRecord[];
  onBack: () => void;
  onShowToast: (msg: string) => void;
}) {
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [tab, setTab] = useState<ReportTab>('pnl');
  const [exporting, setExporting] = useState<string | null>(null);

  const report = useMemo(
    () =>
      computeCompleteReport({
        period,
        customers,
        suppliers,
        stock,
        invoices,
        purchases,
        payments,
        expenses,
        auditLogs,
      }),
    [period, customers, suppliers, stock, invoices, purchases, payments, expenses, auditLogs]
  );

  const { pnl } = report;

  const handleExport = async (kind: 'pdf' | 'excel', mode: 'download' | 'share') => {
    setExporting(`${kind}-${mode}`);
    try {
      const result =
        kind === 'pdf'
          ? await exportReportPdf(report, mode)
          : await exportReportExcel(report, mode);
      onShowToast(
        `${kind.toUpperCase()} report ${result === 'shared' ? 'shared' : 'downloaded'}.`
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onShowToast(err instanceof Error ? err.message : `Could not export ${kind.toUpperCase()}.`);
    } finally {
      setExporting(null);
    }
  };

  const tabs: { id: ReportTab; label: string }[] = [
    { id: 'pnl', label: 'P&L' },
    { id: 'sales', label: 'Sales' },
    { id: 'stock', label: 'Stock' },
    { id: 'parties', label: 'Parties' },
    { id: 'staff', label: 'Staff' },
    { id: 'audit', label: 'Audit' },
  ];

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <div className="bg-[#0B1B36] text-white px-4 pt-3 pb-4 rounded-b-[26px] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="w-10 h-10 -ml-1 rounded-xl flex items-center justify-center text-white/90 hover:bg-white/10"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="text-center min-w-0">
            <h1 className="text-[16px] font-bold">Profit, Loss & Reports</h1>
            <p className="text-[10.5px] text-[#EAD08B] truncate">{pnl.periodLabel}</p>
          </div>
          <div className="w-10" />
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 bg-[#11274B] rounded-xl">
          {([
            { id: 'daily', label: 'Daily' },
            { id: 'weekly', label: 'Weekly' },
            { id: 'monthly', label: 'Monthly' },
            { id: 'all', label: 'All' },
          ] as const).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`h-8 rounded-lg text-[11.5px] font-semibold transition-colors ${
                period === p.id ? 'bg-[#D8B45B] text-[#061021]' : 'text-slate-200 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-[#11274B] rounded-xl p-3">
            <p className="text-[10.5px] text-slate-300">Billed Sales Revenue</p>
            <p className="mt-0.5 text-[16px] font-bold font-mono tabular-nums text-white">
              {formatINR(pnl.billedSalesRevenue)}
            </p>
          </div>
          <div className="bg-[#11274B] rounded-xl p-3">
            <p className="text-[10.5px] text-slate-300">Actual Cash Received</p>
            <p className="mt-0.5 text-[16px] font-bold font-mono tabular-nums text-[#EAD08B]">
              {formatINR(pnl.cashReceived)}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-3.5 space-y-3.5">
        {/* Export PDF & Excel Bar */}
        <div className="grid grid-cols-2 gap-2">
          <div className="flex rounded-xl overflow-hidden border border-slate-200 bg-white">
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => void handleExport('pdf', 'download')}
              className="flex-1 h-9 px-2 text-[11.5px] font-semibold text-[#0B1B36] flex items-center justify-center gap-1.5 hover:bg-slate-50 disabled:opacity-50"
            >
              {exporting === 'pdf-download' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-rose-700" />
              )}
              <span>PDF</span>
            </button>
            <button
              type="button"
              aria-label="Share PDF"
              disabled={Boolean(exporting)}
              onClick={() => void handleExport('pdf', 'share')}
              className="w-9 h-9 border-l border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex rounded-xl overflow-hidden border border-slate-200 bg-white">
            <button
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => void handleExport('excel', 'download')}
              className="flex-1 h-9 px-2 text-[11.5px] font-semibold text-[#0B1B36] flex items-center justify-center gap-1.5 hover:bg-slate-50 disabled:opacity-50"
            >
              {exporting === 'excel-download' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              )}
              <span>Excel</span>
            </button>
            <button
              type="button"
              aria-label="Share Excel"
              disabled={Boolean(exporting)}
              onClick={() => void handleExport('excel', 'share')}
              className="w-9 h-9 border-l border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Report Navigation Tabs */}
        <div className="flex gap-1 overflow-x-auto pb-0.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-[#0B1B36] text-[#EAD08B]'
                  : 'bg-white text-slate-600 border border-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'pnl' ? (
          <div className="space-y-3.5">
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5 text-[12.5px]">
              <SectionTitle title="Profit & Loss Statement" />
              <div className="flex justify-between">
                <span className="text-slate-600">Billed Sales Revenue ({pnl.invoiceCount} bills)</span>
                <span className="font-mono tabular-nums font-bold text-[#0B1B36]">
                  {formatINR(pnl.billedSalesRevenue)}
                </span>
              </div>
              <div className="flex justify-between text-[11.5px]">
                <span className="text-slate-500">Less: Unpaid Credit (not cash)</span>
                <span className="font-mono tabular-nums text-amber-700 font-semibold">
                  {formatINR(pnl.unpaidSalesInPeriod)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Purchase Costs ({pnl.purchaseCount} lots)</span>
                <span className="font-mono tabular-nums font-semibold text-rose-700">
                  -{formatINR(pnl.purchaseCosts)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Business Expenses ({pnl.expenseCount} entries)</span>
                <span className="font-mono tabular-nums font-semibold text-rose-700">
                  -{formatINR(pnl.businessExpenses)}
                </span>
              </div>

              <div className="pt-2.5 border-t border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="font-bold text-[#0B1B36]">Net Profit / (Loss)</p>
                    <p className="text-[10.5px] text-slate-500">Accrual: Sales − Purchases − Expenses</p>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-[16px] font-bold ${
                      pnl.netAccrualProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatINR(pnl.netAccrualProfit)}
                  </span>
                </div>
                <div className="flex justify-between items-center bg-[#EEF3FB] rounded-xl px-3 py-2.5">
                  <div>
                    <p className="font-bold text-[#0B1B36] text-[12px]">Cash Flow (Received Basis)</p>
                    <p className="text-[10px] text-slate-600">Cash Received − Purchases − Expenses</p>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-[14.5px] font-bold ${
                      pnl.netCashFlow >= 0 ? 'text-[#154090]' : 'text-rose-700'
                    }`}
                  >
                    {formatINR(pnl.netCashFlow)}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
              <SectionTitle title="Expenses by Category" />
              {report.expenseByCategory.map((row) => (
                <div key={row.category} className="space-y-1">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#0B1B36]">
                      {row.category} <span className="text-slate-400 font-normal">({row.count})</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-700">
                      {formatINR(row.amount)} · {row.sharePct}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#154090]"
                      style={{ width: `${row.amount > 0 ? Math.max(6, row.sharePct) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {tab === 'sales' ? (
          <div className="space-y-3.5">
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
              <SectionTitle title="Daily Sales Report" />
              {report.dailySales.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-4 text-center">No sales recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.dailySales.map((d) => (
                    <div key={d.key} className="py-2.5 flex items-center justify-between text-[12px]">
                      <div>
                        <p className="font-semibold text-[#0B1B36]">{d.label}</p>
                        <p className="text-[10.5px] text-slate-500">{d.invoiceCount} bill(s)</p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-[#0B1B36]">{formatINR(d.billedTotal)}</p>
                        <p className="text-[10.5px] text-slate-500">
                          Paid {formatINR(d.paidTotal)} · Due {formatINR(d.pendingTotal)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
              <SectionTitle title="Monthly Sales Report" />
              {report.monthlySales.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-4 text-center">No monthly sales data yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.monthlySales.map((m) => (
                    <div key={m.key} className="py-2.5 flex items-center justify-between text-[12px]">
                      <div>
                        <p className="font-semibold text-[#0B1B36]">{m.label}</p>
                        <p className="text-[10.5px] text-slate-500">{m.invoiceCount} bill(s)</p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <p className="font-bold text-[#0B1B36]">{formatINR(m.billedTotal)}</p>
                        <p className="text-[10.5px] text-emerald-700">Paid {formatINR(m.paidTotal)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
              <SectionTitle title="Sales by Fish Variety (KG / BOX)" />
              {report.varietySales.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-4 text-center">No billed items in period.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.varietySales.map((v) => (
                    <div
                      key={`${v.species}-${v.unit}`}
                      className="py-2 flex items-center justify-between text-[12px]"
                    >
                      <span className="font-semibold text-[#0B1B36]">{v.species}</span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {v.qty} {v.unit} · {formatINR(v.total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === 'stock' ? (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[#0B1B36] text-white rounded-2xl p-3.5">
                <p className="text-[10.5px] text-slate-300">Available KG</p>
                <p className="mt-1 text-[18px] font-bold font-mono tabular-nums text-[#EAD08B]">
                  {report.totalKgAvailable} KG
                </p>
              </div>
              <div className="bg-[#154090] text-white rounded-2xl p-3.5">
                <p className="text-[10.5px] text-blue-100">Available BOX</p>
                <p className="mt-1 text-[18px] font-bold font-mono tabular-nums text-[#EAD08B]">
                  {report.totalBoxAvailable} BOX
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
              <SectionTitle title={`Stock Ledger · Est. Value ${formatINR(report.totalStockValue)}`} />
              {report.stockRows.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-4 text-center">No stock records yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.stockRows.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-start justify-between gap-2 text-[12px]">
                      <div>
                        <p className="font-bold text-[#0B1B36]">{s.species}</p>
                        <p className="text-[10.5px] text-slate-500">
                          Bought {s.purchasedQty} · Sold {s.soldQty} · 1 BOX = {s.kgPerBox} KG
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="font-bold text-[#0B1B36]">
                          {s.availableQty} {s.unit}
                        </p>
                        <p className="text-[10.5px] text-[#154090]">{formatINR(s.estimatedValue)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === 'parties' ? (
          <div className="space-y-3.5">
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
              <SectionTitle
                title={`Customer Pending · ${formatINR(report.totalCustomerPending)}`}
              />
              {report.customerPending.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-3 text-center">No customers yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.customerPending.map((c) => (
                    <div key={c.id} className="py-2 flex items-center justify-between text-[12px]">
                      <div className="min-w-0 pr-2">
                        <p className="font-semibold text-[#0B1B36] truncate">{c.name}</p>
                        <p className="text-[10.5px] text-slate-500 truncate">
                          Paid {formatINR(c.totalPaid)} of {formatINR(c.totalPurchase)}
                        </p>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          c.pendingBalance > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatINR(c.pendingBalance)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
              <SectionTitle
                title={`Supplier Pending · ${formatINR(report.totalSupplierPending)}`}
              />
              {report.supplierPending.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-3 text-center">No suppliers yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.supplierPending.map((s) => (
                    <div key={s.id} className="py-2 flex items-center justify-between text-[12px]">
                      <div className="min-w-0 pr-2">
                        <p className="font-semibold text-[#0B1B36] truncate">{s.name}</p>
                        <p className="text-[10.5px] text-slate-500 truncate">
                          Purchases: {formatINR(s.totalPurchased)} · {s.harbor}
                        </p>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-[#0B1B36] shrink-0">
                        {formatINR(s.payableBalance)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
              <SectionTitle title={`Purchases in Period (${report.filteredPurchases.length})`} />
              {report.filteredPurchases.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-3 text-center">No purchases in period.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.filteredPurchases.map((p) => (
                    <div key={p.id} className="py-2 flex items-center justify-between text-[12px]">
                      <div className="min-w-0 pr-2">
                        <p className="font-semibold text-[#0B1B36] truncate">{p.supplierName}</p>
                        <p className="text-[10.5px] text-slate-500">
                          {p.species || 'Lot'} · {p.quantity || 0} {p.unit || 'KG'} · {p.arrivalDate}
                        </p>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-[#0B1B36] shrink-0">
                        {formatINR(p.totalAmount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        {tab === 'staff' ? (
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
            <SectionTitle title="Employee Activity Report" />
            {report.employeeActivity.length === 0 ? (
              <p className="text-[12px] text-slate-500 py-6 text-center">
                No billing or receipt activity recorded in this period.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {report.employeeActivity.map((a) => (
                  <div key={a.actorKey} className="py-3 space-y-1.5">
                    <p className="text-[13px] font-bold text-[#0B1B36]">{a.staffName}</p>
                    <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                      <div className="bg-[#F3F5F9] rounded-xl px-3 py-2">
                        <p className="text-slate-500">Bills Created ({a.billsCreated})</p>
                        <p className="font-mono font-bold text-[#0B1B36]">
                          {formatINR(a.billedValue)}
                        </p>
                      </div>
                      <div className="bg-[#F3F5F9] rounded-xl px-3 py-2">
                        <p className="text-slate-500">Receipts ({a.paymentsRecorded})</p>
                        <p className="font-mono font-bold text-emerald-700">
                          {formatINR(a.amountCollected)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'audit' ? (
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#154090]" />
              <SectionTitle title={`Immutable Audit History (${auditLogs.length})`} />
            </div>
            {auditLogs.length === 0 ? (
              <p className="text-[12px] text-slate-500 py-6 text-center">
                No financial audit logs recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 space-y-1 text-[11.5px]">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#0B1B36]">{log.summary}</p>
                      <span className="text-[10px] font-mono text-slate-400 shrink-0">
                        {log.actorRole}
                      </span>
                    </div>
                    {log.previousValue ? (
                      <p className="text-[10.5px] text-rose-700 font-mono">Old: {log.previousValue}</p>
                    ) : null}
                    {log.newValue ? (
                      <p className="text-[10.5px] text-emerald-700 font-mono">New: {log.newValue}</p>
                    ) : null}
                    <p className="text-[10.5px] text-slate-500">
                      {log.actorName} · {log.date}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ProfileSettingsScreen({
  role,
  companySettings,
  employees,
  onOpenCompanySettings,
  onOpenNotifications,
  onAssignEmployee,
  onToggleEmployee,
  onRevokeEmployee,
  onSignedOut,
  onShowToast,
}: {
  role: UserRole;
  companySettings: CompanySettings;
  employees: EmployeeRecord[];
  onOpenCompanySettings: () => void;
  onOpenNotifications: () => void;
  onAssignEmployee: (input: {
    uid: string;
    displayName: string;
    phoneNumber: string;
  }) => Promise<void>;
  onToggleEmployee: (emp: EmployeeRecord, nextActive: boolean) => Promise<void>;
  onRevokeEmployee: (uid: string) => Promise<void>;
  onSignedOut: () => void;
  onShowToast: (msg: string) => void;
}) {
  const { user, displayName, defaultUnit, compactReceipts, setLocalPrefs, logout } = useAuth();
  const [unit, setUnit] = useState<StockUnit>(defaultUnit);
  const [compact, setCompact] = useState(compactReceipts);
  const [name, setName] = useState(displayName);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  const [empSheetOpen, setEmpSheetOpen] = useState(false);
  const [empUid, setEmpUid] = useState('');
  const [empName, setEmpName] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empSaving, setEmpSaving] = useState(false);
  const [busyEmpUid, setBusyEmpUid] = useState<string | null>(null);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);

  const isAdmin = role === 'admin';
  const activeEmpCount = employees.filter((e) => e.active).length;
  const suspendedEmpCount = employees.length - activeEmpCount;

  const handleSavePrefs = async (nextUnit: StockUnit, nextCompact: boolean) => {
    setUnit(nextUnit);
    setCompact(nextCompact);
    if (!user) return;
    setSaving(true);
    try {
      await updateUserPreferences(user.uid, {
        displayName: name.trim() || displayName,
        phoneNumber: user.phoneNumber || '',
        defaultUnit: nextUnit,
        compactReceipts: nextCompact,
      });
      setLocalPrefs({
        displayName: name.trim() || displayName,
        defaultUnit: nextUnit,
        compactReceipts: nextCompact,
      });
      onShowToast('Preferences saved to Cloud Firestore.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUid = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopied(true);
      onShowToast('Firebase UID copied.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onShowToast('Copy UID manually.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = empUid.trim();
    const dName = empName.trim();
    const phone = empPhone.trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) {
      onShowToast('Enter a valid Firebase UID (letters, numbers, _ or -).');
      return;
    }
    if (dName.length < 2 || phone.length < 8) {
      onShowToast('Enter employee name and valid mobile number.');
      return;
    }
    setEmpSaving(true);
    try {
      await onAssignEmployee({ uid, displayName: dName, phoneNumber: phone });
      setEmpUid('');
      setEmpName('');
      setEmpPhone('');
      setEmpSheetOpen(false);
      onShowToast('Employee account assigned in Firestore.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not assign employee.');
    } finally {
      setEmpSaving(false);
    }
  };

  const handleToggle = async (emp: EmployeeRecord) => {
    setBusyEmpUid(emp.uid);
    setConfirmRemoveUid(null);
    try {
      await onToggleEmployee(emp, !emp.active);
      onShowToast(emp.active ? `${emp.displayName} suspended.` : `${emp.displayName} activated.`);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not update employee status.');
    } finally {
      setBusyEmpUid(null);
    }
  };

  const handleRevoke = async (emp: EmployeeRecord) => {
    if (confirmRemoveUid !== emp.uid) {
      setConfirmRemoveUid(emp.uid);
      return;
    }
    setBusyEmpUid(emp.uid);
    try {
      await onRevokeEmployee(emp.uid);
      setConfirmRemoveUid(null);
      onShowToast(`${emp.displayName} removed from active employees.`);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not remove employee.');
    } finally {
      setBusyEmpUid(null);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <div className="bg-[#0B1B36] text-white px-5 pt-6 pb-6 rounded-b-[26px]">
        <div className="flex items-center gap-3.5">
          <img
            src={isAdmin ? BRAND_ASSETS.adminAvatar : BRAND_ASSETS.employeeAvatar}
            alt={isAdmin ? 'Admin portrait' : 'Employee portrait'}
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl object-cover ring-2 ring-[#D8B45B]/60 shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-[18px] font-bold truncate">{displayName}</h1>
            <p className="text-[12px] text-[#EAD08B] font-medium flex items-center gap-1.5 mt-0.5">
              {isAdmin ? <ShieldCheck className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
              <span>{isAdmin ? 'Verified Admin' : 'Verified Employee'}</span>
            </p>
            <p className="text-[11.5px] font-mono tabular-nums text-slate-300 mt-0.5">
              {user?.phoneNumber || 'Phone verified'}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2">
          <SectionTitle title="Account Identity (Read Only)" />
          <p className="text-[11.5px] text-slate-500">
            Your role is controlled strictly by Firestore backend documents and cannot be changed from the app.
          </p>
          <div className="flex items-center gap-2 pt-1">
            <code className="flex-1 text-[10.5px] font-mono bg-slate-100 rounded-lg px-2.5 py-2 text-[#0B1B36] truncate">
              {user?.uid || '—'}
            </code>
            <button
              type="button"
              onClick={handleCopyUid}
              aria-label="Copy UID"
              className="w-9 h-9 rounded-lg bg-[#EEF3FB] text-[#154090] flex items-center justify-center shrink-0"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
          <div className="p-4 space-y-2">
            <label className="text-[12px] font-semibold text-[#0B1B36] block">Display Name</label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex-1 h-10 px-3 rounded-xl border border-slate-300 text-[13px] outline-none"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSavePrefs(unit, compact)}
                className="h-10 px-3.5 rounded-xl bg-[#0B1B36] text-[#EAD08B] text-[12px] font-semibold shrink-0 disabled:opacity-50"
              >
                {saving ? '...' : 'Save'}
              </button>
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-[#EEF3FB] text-[#154090] flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0B1B36]">Default Stock Unit</p>
                <p className="text-[11px] text-slate-500">Only KG and BOX allowed</p>
              </div>
            </div>
            <div className="flex gap-1 p-0.5 bg-slate-100 rounded-lg shrink-0">
              {(['KG', 'BOX'] as StockUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSavePrefs(u, compact)}
                  className={`px-2.5 h-7 rounded-md text-[11px] font-bold transition-colors ${
                    unit === u ? 'bg-[#0B1B36] text-[#EAD08B]' : 'text-slate-600'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#0B1B36]">Compact Bill Print</p>
              <p className="text-[11px] text-slate-500">Optimize layout for thermal receipts</p>
            </div>
            <button
              type="button"
              role="switch"
              disabled={saving}
              aria-checked={compact}
              onClick={() => void handleSavePrefs(unit, !compact)}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                compact ? 'bg-[#154090]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  compact ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <InvoiceLogoMark
                logoDataUrl={companySettings.logoDataUrl}
                companyName={companySettings.companyName || BRAND_INFO.fullName}
                size={40}
                tone="light"
              />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0B1B36] truncate">
                  {companySettings.companyName || BRAND_INFO.fullName}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {companySettings.brandName || BRAND_INFO.shortName} ·{' '}
                  {companySettings.logoDataUrl ? 'Custom logo active' : 'No logo uploaded'}
                </p>
              </div>
            </div>
            {isAdmin ? (
              <button
                type="button"
                onClick={onOpenCompanySettings}
                className="h-8 px-2.5 rounded-lg bg-[#EEF3FB] text-[#154090] text-[11px] font-semibold shrink-0 hover:bg-[#E2ECFA]"
              >
                Edit
              </button>
            ) : null}
          </div>
        </div>

        {isAdmin ? (
          <button
            type="button"
            onClick={onOpenNotifications}
            className="w-full bg-white rounded-2xl p-4 border border-slate-200/80 flex items-center justify-between gap-3 text-left hover:border-[#154090]/40 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#0B1B36]">WhatsApp &amp; SMS Alerts</p>
                <p className="text-[11px] text-slate-500 truncate">
                  Templates, toggles, consent &amp; history
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[#154090] shrink-0">Manage</span>
          </button>
        ) : null}

        {isAdmin ? (
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <SectionTitle title="Manage Employees" />
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {activeEmpCount} active · {suspendedEmpCount} suspended
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmpSheetOpen(true)}
                className="h-8 px-2.5 rounded-lg bg-[#0B1B36] text-[#EAD08B] text-[11px] font-semibold flex items-center gap-1 shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            {employees.length === 0 ? (
              <p className="text-[12px] text-slate-500 py-3 text-center">
                No employees assigned yet. Ask staff to share their Firebase UID from the approval screen.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {employees.map((emp) => {
                  const busy = busyEmpUid === emp.uid;
                  const confirming = confirmRemoveUid === emp.uid;
                  return (
                    <div key={emp.uid} className="py-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[13px] font-bold text-[#0B1B36] truncate">
                            {emp.displayName}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-600">
                            {emp.phoneNumber}
                          </p>
                          <p className="text-[10px] font-mono text-slate-400 truncate max-w-[200px]">
                            UID: {emp.uid}
                          </p>
                        </div>
                        <span
                          className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                            emp.active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {emp.active ? 'Active' : 'Suspended'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggle(emp)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-[#0B1B36] flex items-center gap-1 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {busy ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : emp.active ? (
                            <Ban className="w-3 h-3 text-amber-700" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                          )}
                          <span>{emp.active ? 'Suspend' : 'Activate'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRevoke(emp)}
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50 ${
                            confirming
                              ? 'bg-rose-700 text-white'
                              : 'border border-rose-200 text-rose-700 hover:bg-rose-50'
                          }`}
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{confirming ? 'Tap to confirm' : 'Remove'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-[#154090]" />
              <SectionTitle title="Employee Role Restrictions" />
            </div>
            <p className="text-[11.5px] text-slate-600 leading-relaxed">
              Admin settings, role assignment, expenses, P&amp;L reports, supplier balances, and edits/deletions of past bills or payments are locked at the backend security rules level.
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            void logout().then(onSignedOut);
          }}
          className="w-full h-12 rounded-xl bg-white border border-rose-200 text-rose-700 font-semibold text-[13.5px] flex items-center justify-center gap-2 hover:bg-rose-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>

        <p className="text-center text-[11px] text-slate-400 pb-2">
          {BRAND_INFO.appName} · Firebase Auth & Firestore
        </p>
      </div>

      {isAdmin ? (
        <BottomSheet
          open={empSheetOpen}
          title="Assign Employee Account"
          onClose={() => setEmpSheetOpen(false)}
        >
          <form onSubmit={handleAssignSubmit} className="space-y-3.5">
            <p className="text-[11.5px] text-slate-600 leading-relaxed">
              Employees sign in via mobile OTP and appear on the Pending Approval screen with their Firebase UID. Enter that UID below to grant Employee billing access only.
            </p>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                Firebase UID
              </label>
              <input
                type="text"
                required
                value={empUid}
                onChange={(e) => setEmpUid(e.target.value)}
                placeholder="Paste employee Firebase UID"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-[12.5px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="e.g., Ramesh Kumar"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-[13.5px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                required
                minLength={8}
                maxLength={20}
                value={empPhone}
                onChange={(e) => setEmpPhone(e.target.value)}
                placeholder="+919876543210"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-[13.5px] outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={empSaving}
              className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {empSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{empSaving ? 'Assigning...' : 'Grant Employee Access'}</span>
            </button>
          </form>
        </BottomSheet>
      ) : null}
    </div>
  );
}
