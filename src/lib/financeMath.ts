import {
  EXPENSE_CATEGORIES,
  type AuditLogRecord,
  type CustomerRecord,
  type ExpenseCategory,
  type ExpenseRecord,
  type FishStockItem,
  type InvoiceRecord,
  type PaymentRecord,
  type PurchaseRecord,
  type StockUnit,
  type SupplierRecord,
} from '../types/snf';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'all';

export interface ProfitLossSummary {
  period: ReportPeriod;
  periodLabel: string;
  /** Total value of invoices billed in the period (includes unpaid credit portions). */
  billedSalesRevenue: number;
  /** Actual cash/UPI/bank receipts collected from customers in the period. Never includes unpaid balances. */
  cashReceived: number;
  /** Unpaid portion of invoices raised in the period (billedSalesRevenue - paidOnInvoicesInPeriod). */
  unpaidSalesInPeriod: number;
  /** Total paid amount recorded directly on invoices dated inside the period. */
  paidOnInvoicesInPeriod: number;
  /** Total supplier purchase costs recorded in the period. */
  purchaseCosts: number;
  /** Total logged business expenses in the period. */
  businessExpenses: number;
  /** Gross margin on billed sales (Billed Sales Revenue - Purchase Costs). */
  grossProfit: number;
  /** Net accrual profit or loss (Billed Sales Revenue - Purchase Costs - Business Expenses). */
  netAccrualProfit: number;
  /** Cash-basis surplus or deficit (Actual Cash Received - Purchase Costs - Business Expenses). */
  netCashFlow: number;
  invoiceCount: number;
  purchaseCount: number;
  expenseCount: number;
  paymentReceiptCount: number;
}

export interface SalesBucketRow {
  key: string;
  label: string;
  invoiceCount: number;
  billedTotal: number;
  paidTotal: number;
  pendingTotal: number;
}

export interface VarietySalesRow {
  species: string;
  unit: StockUnit;
  qty: number;
  total: number;
}

export interface ExpenseCategoryRow {
  category: string;
  count: number;
  amount: number;
  sharePct: number;
}

export interface CustomerBalanceRow {
  id: string;
  name: string;
  shopName: string;
  phone: string;
  marketArea: string;
  totalPurchase: number;
  totalPaid: number;
  pendingBalance: number;
  status: CustomerRecord['status'];
}

export interface SupplierBalanceRow {
  id: string;
  name: string;
  harbor: string;
  phone: string;
  preferredUnit: StockUnit;
  totalPurchased: number;
  payableBalance: number;
}

export interface StockReportRow {
  id: string;
  species: string;
  unit: StockUnit;
  availableQty: number;
  purchasedQty: number;
  soldQty: number;
  kgPerBox: number;
  ratePerUnit: number;
  estimatedValue: number;
  freshness: FishStockItem['freshness'];
}

export interface EmployeeActivityRow {
  staffName: string;
  actorKey: string;
  billsCreated: number;
  billedValue: number;
  paymentsRecorded: number;
  amountCollected: number;
}

export interface CompleteReportSnapshot {
  generatedAt: string;
  pnl: ProfitLossSummary;
  filteredInvoices: InvoiceRecord[];
  filteredPurchases: PurchaseRecord[];
  filteredExpenses: ExpenseRecord[];
  filteredPayments: PaymentRecord[];
  dailySales: SalesBucketRow[];
  monthlySales: SalesBucketRow[];
  varietySales: VarietySalesRow[];
  expenseByCategory: ExpenseCategoryRow[];
  customerPending: CustomerBalanceRow[];
  totalCustomerPending: number;
  supplierPending: SupplierBalanceRow[];
  totalSupplierPending: number;
  stockRows: StockReportRow[];
  totalKgAvailable: number;
  totalBoxAvailable: number;
  totalStockValue: number;
  employeeActivity: EmployeeActivityRow[];
  auditLogs: AuditLogRecord[];
}

function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export function getInvoiceTotalAmount(inv: InvoiceRecord): number {
  return roundMoney(inv.items.reduce((sum, item) => sum + item.qty * item.rate, 0));
}

function parseIsoOrFallback(iso?: string, fallbackMs?: number, labelDate?: string): Date | null {
  if (iso && /^\d{4}-\d{2}-\d{2}/.test(iso)) {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d, 12, 0, 0, 0);
    }
  }
  if (typeof fallbackMs === 'number' && Number.isFinite(fallbackMs) && fallbackMs > 0) {
    return new Date(fallbackMs);
  }
  if (labelDate) {
    const parsed = Date.parse(labelDate);
    if (!Number.isNaN(parsed)) return new Date(parsed);
  }
  return null;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

export function getLocalIsoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isDateInPeriod(date: Date | null, period: ReportPeriod, refDate: Date = new Date()): boolean {
  if (period === 'all') return true;
  if (!date) return false;
  const target = startOfDay(date).getTime();
  const todayStart = startOfDay(refDate).getTime();
  const todayEnd = endOfDay(refDate).getTime();

  if (period === 'daily') {
    return target >= todayStart && target <= todayEnd;
  }
  if (period === 'weekly') {
    const sevenDaysAgo = new Date(refDate);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    return target >= startOfDay(sevenDaysAgo).getTime() && target <= todayEnd;
  }
  // monthly: current calendar month
  return date.getFullYear() === refDate.getFullYear() && date.getMonth() === refDate.getMonth();
}

export function getPeriodLabel(period: ReportPeriod, refDate: Date = new Date()): string {
  if (period === 'daily') {
    return refDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  if (period === 'weekly') {
    const start = new Date(refDate);
    start.setDate(start.getDate() - 6);
    const fmt = (d: Date) => d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    return `${fmt(start)} – ${fmt(refDate)} ${refDate.getFullYear()}`;
  }
  if (period === 'monthly') {
    return refDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }
  return 'All Recorded Dates';
}

function normalizeLegacyCategory(cat: string): ExpenseCategory {
  if (cat === 'Transport' || cat === 'Fuel') return 'Transport';
  if (cat === 'Labour' || cat === 'Loading Labor') return 'Labour';
  if (cat === 'Ice' || cat === 'Ice & Cold Storage') return 'Ice';
  if (cat === 'Electricity') return 'Electricity';
  if (cat === 'Packing' || cat === 'Packaging') return 'Packing';
  return 'Other';
}

export function normalizeExpenseCategory(cat: string): ExpenseCategory {
  return normalizeLegacyCategory(cat);
}

export function computeCompleteReport(input: {
  period: ReportPeriod;
  refDate?: Date;
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  stock: FishStockItem[];
  invoices: InvoiceRecord[];
  purchases: PurchaseRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  auditLogs?: AuditLogRecord[];
}): CompleteReportSnapshot {
  const refDate = input.refDate ?? new Date();
  const { period } = input;

  const filteredInvoices = input.invoices.filter((inv) =>
    isDateInPeriod(parseIsoOrFallback(inv.dateIso, inv.createdAtMs, inv.date), period, refDate)
  );
  const filteredPurchases = input.purchases.filter((pur) =>
    isDateInPeriod(parseIsoOrFallback(pur.dateIso, pur.createdAtMs, pur.arrivalDate), period, refDate)
  );
  const filteredExpenses = input.expenses.filter((exp) =>
    isDateInPeriod(parseIsoOrFallback(exp.expenseDate, exp.createdAtMs, exp.date), period, refDate)
  );
  const filteredPayments = input.payments.filter((pay) =>
    isDateInPeriod(parseIsoOrFallback(pay.dateIso, pay.createdAtMs, pay.date), period, refDate)
  );

  // Core Profit & Loss calculations (never counts unpaid customer balances as received cash)
  const billedSalesRevenue = roundMoney(
    filteredInvoices.reduce((sum, inv) => sum + getInvoiceTotalAmount(inv), 0)
  );
  const paidOnInvoicesInPeriod = roundMoney(
    filteredInvoices.reduce((sum, inv) => sum + Math.min(inv.paidAmount, getInvoiceTotalAmount(inv)), 0)
  );
  const unpaidSalesInPeriod = roundMoney(Math.max(0, billedSalesRevenue - paidOnInvoicesInPeriod));

  const customerReceipts = filteredPayments.filter((p) => p.partyType === 'Customer');
  const cashReceived = roundMoney(customerReceipts.reduce((sum, p) => sum + p.amount, 0));

  const purchaseCosts = roundMoney(
    filteredPurchases.reduce((sum, p) => sum + p.totalAmount, 0)
  );
  const businessExpenses = roundMoney(
    filteredExpenses.reduce((sum, e) => sum + e.amount, 0)
  );

  const grossProfit = roundMoney(billedSalesRevenue - purchaseCosts);
  const netAccrualProfit = roundMoney(billedSalesRevenue - purchaseCosts - businessExpenses);
  const netCashFlow = roundMoney(cashReceived - purchaseCosts - businessExpenses);

  const pnl: ProfitLossSummary = {
    period,
    periodLabel: getPeriodLabel(period, refDate),
    billedSalesRevenue,
    cashReceived,
    unpaidSalesInPeriod,
    paidOnInvoicesInPeriod,
    purchaseCosts,
    businessExpenses,
    grossProfit,
    netAccrualProfit,
    netCashFlow,
    invoiceCount: filteredInvoices.length,
    purchaseCount: filteredPurchases.length,
    expenseCount: filteredExpenses.length,
    paymentReceiptCount: customerReceipts.length,
  };

  // Daily & Monthly sales buckets (computed across ALL loaded invoices so reports always give full picture)
  const dailyMap = new Map<string, SalesBucketRow>();
  const monthlyMap = new Map<string, SalesBucketRow>();
  for (const inv of input.invoices) {
    const dt = parseIsoOrFallback(inv.dateIso, inv.createdAtMs, inv.date) ?? refDate;
    const dayKey = getLocalIsoDate(dt);
    const dayLabel = dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const monthKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const monthLabel = dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });

    const total = getInvoiceTotalAmount(inv);
    const paid = Math.min(inv.paidAmount, total);
    const pending = roundMoney(Math.max(0, total - paid));

    const dPrev = dailyMap.get(dayKey) ?? {
      key: dayKey,
      label: dayLabel,
      invoiceCount: 0,
      billedTotal: 0,
      paidTotal: 0,
      pendingTotal: 0,
    };
    dailyMap.set(dayKey, {
      ...dPrev,
      invoiceCount: dPrev.invoiceCount + 1,
      billedTotal: roundMoney(dPrev.billedTotal + total),
      paidTotal: roundMoney(dPrev.paidTotal + paid),
      pendingTotal: roundMoney(dPrev.pendingTotal + pending),
    });

    const mPrev = monthlyMap.get(monthKey) ?? {
      key: monthKey,
      label: monthLabel,
      invoiceCount: 0,
      billedTotal: 0,
      paidTotal: 0,
      pendingTotal: 0,
    };
    monthlyMap.set(monthKey, {
      ...mPrev,
      invoiceCount: mPrev.invoiceCount + 1,
      billedTotal: roundMoney(mPrev.billedTotal + total),
      paidTotal: roundMoney(mPrev.paidTotal + paid),
      pendingTotal: roundMoney(mPrev.pendingTotal + pending),
    });
  }

  const dailySales = Array.from(dailyMap.values()).sort((a, b) => b.key.localeCompare(a.key));
  const monthlySales = Array.from(monthlyMap.values()).sort((a, b) => b.key.localeCompare(a.key));

  // Variety sales breakdown (filtered by period, strictly KG / BOX)
  const speciesMap = new Map<string, VarietySalesRow>();
  for (const inv of filteredInvoices) {
    for (const item of inv.items) {
      const k = `${item.species}::${item.unit}`;
      const prev = speciesMap.get(k) ?? {
        species: item.species,
        unit: item.unit,
        qty: 0,
        total: 0,
      };
      speciesMap.set(k, {
        ...prev,
        qty: roundMoney(prev.qty + item.qty),
        total: roundMoney(prev.total + item.qty * item.rate),
      });
    }
  }
  const varietySales = Array.from(speciesMap.values()).sort((a, b) => b.total - a.total);

  // Expense category breakdown (filtered by period)
  const expCatMap = new Map<ExpenseCategory, { count: number; amount: number }>();
  for (const cat of EXPENSE_CATEGORIES) {
    expCatMap.set(cat, { count: 0, amount: 0 });
  }
  for (const exp of filteredExpenses) {
    const norm = normalizeExpenseCategory(exp.category);
    const prev = expCatMap.get(norm) ?? { count: 0, amount: 0 };
    expCatMap.set(norm, {
      count: prev.count + 1,
      amount: roundMoney(prev.amount + exp.amount),
    });
  }
  const expenseByCategory: ExpenseCategoryRow[] = Array.from(expCatMap.entries())
    .map(([category, info]) => ({
      category,
      count: info.count,
      amount: info.amount,
      sharePct: businessExpenses > 0 ? Math.round((info.amount / businessExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // Customer pending balances (all-time live balances)
  const customerPending: CustomerBalanceRow[] = input.customers
    .map((c) => ({
      id: c.id,
      name: c.name,
      shopName: c.shopName || '',
      phone: c.phone,
      marketArea: c.marketArea,
      totalPurchase: roundMoney(c.totalPurchase),
      totalPaid: roundMoney(c.totalPaid),
      pendingBalance: roundMoney(c.outstandingDue),
      status: c.status,
    }))
    .sort((a, b) => b.pendingBalance - a.pendingBalance);
  const totalCustomerPending = roundMoney(
    customerPending.reduce((sum, c) => sum + c.pendingBalance, 0)
  );

  // Supplier pending balances (all-time live payable + summed recorded purchases)
  const purchasedBySupplier = new Map<string, number>();
  for (const p of input.purchases) {
    purchasedBySupplier.set(
      p.supplierId,
      roundMoney((purchasedBySupplier.get(p.supplierId) || 0) + p.totalAmount)
    );
  }
  const supplierPending: SupplierBalanceRow[] = input.suppliers
    .map((s) => ({
      id: s.id,
      name: s.name,
      harbor: s.harbor,
      phone: s.phone,
      preferredUnit: s.preferredUnit,
      totalPurchased: purchasedBySupplier.get(s.id) || 0,
      payableBalance: roundMoney(s.payableBalance),
    }))
    .sort((a, b) => b.payableBalance - a.payableBalance || b.totalPurchased - a.totalPurchased);
  const totalSupplierPending = roundMoney(
    supplierPending.reduce((sum, s) => sum + s.payableBalance, 0)
  );

  // Fish stock report (strictly KG and BOX)
  const stockRows: StockReportRow[] = input.stock.map((s) => ({
    id: s.id,
    species: s.species,
    unit: s.unit,
    availableQty: roundMoney(s.quantity),
    purchasedQty: roundMoney(s.purchasedQty),
    soldQty: roundMoney(s.soldQty),
    kgPerBox: s.kgPerBox,
    ratePerUnit: roundMoney(s.ratePerUnit),
    estimatedValue: roundMoney(s.quantity * s.ratePerUnit),
    freshness: s.freshness,
  }));
  const totalKgAvailable = roundMoney(
    stockRows.filter((r) => r.unit === 'KG').reduce((sum, r) => sum + r.availableQty, 0)
  );
  const totalBoxAvailable = roundMoney(
    stockRows.filter((r) => r.unit === 'BOX').reduce((sum, r) => sum + r.availableQty, 0)
  );
  const totalStockValue = roundMoney(stockRows.reduce((sum, r) => sum + r.estimatedValue, 0));

  // Employee activity report (filtered by period)
  const staffMap = new Map<string, EmployeeActivityRow>();
  for (const inv of filteredInvoices) {
    const key = inv.createdByUid || inv.createdBy || 'unknown';
    const prev = staffMap.get(key) ?? {
      staffName: inv.createdBy || 'Staff',
      actorKey: key,
      billsCreated: 0,
      billedValue: 0,
      paymentsRecorded: 0,
      amountCollected: 0,
    };
    staffMap.set(key, {
      ...prev,
      billsCreated: prev.billsCreated + 1,
      billedValue: roundMoney(prev.billedValue + getInvoiceTotalAmount(inv)),
    });
  }
  for (const pay of filteredPayments) {
    if (pay.partyType !== 'Customer') continue;
    const key = pay.recordedByUid || pay.recordedBy || 'unknown';
    const prev = staffMap.get(key) ?? {
      staffName: pay.recordedBy || 'Staff',
      actorKey: key,
      billsCreated: 0,
      billedValue: 0,
      paymentsRecorded: 0,
      amountCollected: 0,
    };
    staffMap.set(key, {
      ...prev,
      paymentsRecorded: prev.paymentsRecorded + 1,
      amountCollected: roundMoney(prev.amountCollected + pay.amount),
    });
  }
  const employeeActivity = Array.from(staffMap.values()).sort(
    (a, b) => b.billedValue + b.amountCollected - (a.billedValue + a.amountCollected)
  );

  return {
    generatedAt: refDate.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    pnl,
    filteredInvoices,
    filteredPurchases,
    filteredExpenses,
    filteredPayments,
    dailySales,
    monthlySales,
    varietySales,
    expenseByCategory,
    customerPending,
    totalCustomerPending,
    supplierPending,
    totalSupplierPending,
    stockRows,
    totalKgAvailable,
    totalBoxAvailable,
    totalStockValue,
    employeeActivity,
    auditLogs: input.auditLogs ?? [],
  };
}
