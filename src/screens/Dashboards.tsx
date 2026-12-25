import React from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  FilePlus2,
  IndianRupee,
  Loader2,
  Package,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BRAND_ASSETS,
  BRAND_INFO,
  formatINR,
  getInvoiceTotal,
} from '../data/mockData';
import type {
  CustomerRecord,
  ExpenseRecord,
  FishStockItem,
  InvoiceRecord,
  PaymentRecord,
  ScreenId,
} from '../types/snf';
import { BrandEmblem, SectionTitle } from '../components/common/PhoneUI';
import { getLocalIsoDate } from '../lib/financeMath';

export function AdminDashboard({
  adminLabel,
  stock,
  customers,
  invoices,
  payments,
  expenses,
  loading,
  onRefresh,
  onNavigate,
  onOpenInvoice,
}: {
  adminLabel: string;
  stock: FishStockItem[];
  customers: CustomerRecord[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  expenses: ExpenseRecord[];
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenInvoice: (inv: InvoiceRecord) => void;
}) {
  const totalKg = stock
    .filter((s) => s.unit === 'KG')
    .reduce((sum, s) => sum + s.quantity, 0);
  const totalBoxes = stock
    .filter((s) => s.unit === 'BOX')
    .reduce((sum, s) => sum + s.quantity, 0);
  const lowStockCount = stock.filter((s) => s.freshness === 'Low Stock').length;
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const totalSales = invoices.reduce((sum, inv) => sum + getInvoiceTotal(inv), 0);
  const totalCollections = payments
    .filter((p) => p.partyType === 'Customer')
    .reduce((sum, p) => sum + p.amount, 0);
  const totalReceivables = customers.reduce((sum, c) => sum + c.outstandingDue, 0);

  const quickActions: {
    label: string;
    screen: ScreenId;
    icon: React.ComponentType<{ className?: string }>;
    accent?: boolean;
  }[] = [
    { label: 'New Bill', screen: 'create_bill', icon: FilePlus2, accent: true },
    { label: 'Purchase', screen: 'purchase_entry', icon: ShoppingCart },
    { label: 'Payment', screen: 'payment_entry', icon: IndianRupee },
    { label: 'Stock', screen: 'stock', icon: Package },
    { label: 'Customers', screen: 'customers', icon: Users },
    { label: 'Suppliers', screen: 'suppliers', icon: Building2 },
    { label: 'Expenses', screen: 'expenses', icon: Wallet },
    { label: 'Reports', screen: 'reports', icon: BarChart3 },
  ];

  return (
    <div className="h-full overflow-y-auto phone-scroll bg-[#F3F5F9]">
      <div className="bg-[#0B1B36] text-white px-5 pt-4 pb-6 rounded-b-[26px]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandEmblem size={42} />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.18em] text-[#EAD08B] truncate">
                {BRAND_INFO.shortName} · ADMIN DESK
              </p>
              <h1 className="text-[17px] font-bold tracking-[-0.015em] truncate">
                {adminLabel}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh Firestore data"
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-[#EAD08B] disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              aria-label="Open profile"
              className="w-10 h-10 shrink-0 rounded-full overflow-hidden ring-2 ring-[#D8B45B]/55"
            >
              <img
                src={BRAND_ASSETS.adminAvatar}
                alt="Admin portrait"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[11.5px] text-slate-300">Recorded bill sales</p>
              <p className="mt-1 text-[30px] font-bold font-mono tabular-nums tracking-[-0.03em] leading-none text-white">
                {formatINR(totalSales)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="h-9 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-[#EAD08B] text-[12px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>Reports</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#11274B] px-3 py-2.5">
              <p className="text-[10.5px] text-slate-300">Collections</p>
              <p className="mt-0.5 text-[14px] font-bold font-mono tabular-nums text-[#EAD08B]">
                {formatINR(totalCollections)}
              </p>
            </div>
            <div className="rounded-xl bg-[#11274B] px-3 py-2.5">
              <p className="text-[10.5px] text-slate-300">Receivables</p>
              <p className="mt-0.5 text-[14px] font-bold font-mono tabular-nums text-white">
                {formatINR(totalReceivables)}
              </p>
            </div>
            <div className="rounded-xl bg-[#11274B] px-3 py-2.5">
              <p className="text-[10.5px] text-slate-300">Expenses</p>
              <p className="mt-0.5 text-[14px] font-bold font-mono tabular-nums text-white">
                {formatINR(totalExpenses)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('stock')}
            className="text-left bg-white rounded-2xl p-4 border border-slate-200/80 hover:border-[#154090]/35 transition-colors"
          >
            <p className="text-[11.5px] font-medium text-slate-500">Stock in KG</p>
            <p className="mt-1 text-[22px] font-bold font-mono tabular-nums text-[#0B1B36] leading-tight">
              {totalKg} <span className="text-[12px] font-semibold text-slate-500">KG</span>
            </p>
            <p className="mt-1.5 text-[11px] text-[#154090] font-medium">
              {stock.filter((s) => s.unit === 'KG').length} varieties
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('stock')}
            className="text-left bg-white rounded-2xl p-4 border border-slate-200/80 hover:border-[#154090]/35 transition-colors"
          >
            <p className="text-[11.5px] font-medium text-slate-500">Stock in BOX</p>
            <p className="mt-1 text-[22px] font-bold font-mono tabular-nums text-[#0B1B36] leading-tight">
              {totalBoxes} <span className="text-[12px] font-semibold text-slate-500">BOX</span>
            </p>
            <p className="mt-1.5 text-[11px] text-amber-700 font-medium">
              {lowStockCount} low stock lot{lowStockCount === 1 ? '' : 's'}
            </p>
          </button>
        </div>

        <section className="space-y-3">
          <SectionTitle title="Quick Operations" />
          <div className="grid grid-cols-4 gap-2">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={() => onNavigate(act.screen)}
                  className="bg-white rounded-xl py-3 px-1.5 border border-slate-200/75 hover:border-[#154090]/40 flex flex-col items-center justify-center gap-1.5 min-h-[72px] active:scale-[0.97] transition-all"
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      act.accent
                        ? 'bg-[#0B1B36] text-[#EAD08B]'
                        : 'bg-[#EEF3FB] text-[#154090]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-800 whitespace-nowrap">
                    {act.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2.5">
          <SectionTitle
            title="Recent Bills (Firestore)"
            actionLabel="Create Bill"
            onAction={() => onNavigate('create_bill')}
          />
          <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
            {loading && invoices.length === 0 ? (
              <div className="px-4 py-8 flex items-center justify-center gap-2 text-[12.5px] text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#154090]" />
                <span>Loading bills...</span>
              </div>
            ) : invoices.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-[13px] font-semibold text-slate-700">No bills recorded yet</p>
                <p className="mt-1 text-[11.5px] text-slate-500">
                  Add a buyer and stock item, then create your first invoice.
                </p>
              </div>
            ) : (
              invoices.slice(0, 5).map((inv) => {
                const total = getInvoiceTotal(inv);
                return (
                  <button
                    key={inv.invoiceNo}
                    type="button"
                    onClick={() => onOpenInvoice(inv)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold text-[#0B1B36] truncate">
                        {inv.customerName}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-slate-500 font-mono tabular-nums">
                        {inv.invoiceNo} · {inv.time}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[13.5px] font-bold font-mono tabular-nums text-[#0B1B36]">
                        {formatINR(total)}
                      </p>
                      <p
                        className={`mt-0.5 text-[11px] font-semibold ${
                          inv.paymentStatus === 'Paid'
                            ? 'text-emerald-700'
                            : inv.paymentStatus === 'Partial'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {inv.paymentStatus}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function EmployeeDashboard({
  employeeLabel,
  stock,
  invoices,
  payments,
  loading,
  onRefresh,
  onNavigate,
  onOpenInvoice,
}: {
  employeeLabel: string;
  stock: FishStockItem[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenInvoice: (inv: InvoiceRecord) => void;
}) {
  const todayIso = getLocalIsoDate();
  const todaysInvoices = invoices.filter((inv) => inv.dateIso === todayIso);
  const todaysPayments = payments.filter((p) => p.partyType === 'Customer' && p.dateIso === todayIso);
  const loggedTotal = payments
    .filter((p) => p.partyType === 'Customer')
    .reduce((sum, p) => sum + p.amount, 0);
  const todayCollected = todaysPayments.reduce((sum, p) => sum + p.amount, 0);
  const ownBilledTotal = invoices.reduce((sum, inv) => sum + getInvoiceTotal(inv), 0);

  return (
    <div className="h-full overflow-y-auto phone-scroll bg-[#F3F5F9]">
      <div className="bg-[#154090] text-white px-5 pt-4 pb-6 rounded-b-[26px]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={BRAND_ASSETS.employeeAvatar}
              alt="Employee portrait"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover ring-2 ring-[#EAD08B]/70 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold tracking-[0.15em] text-[#EAD08B]">
                EMPLOYEE BILLING DESK
              </p>
              <h1 className="text-[17px] font-bold truncate">{employeeLabel}</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh data"
            className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center text-white shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#0B1B36]/55 px-3.5 py-3">
            <p className="text-[11px] text-slate-200">Your Bills ({invoices.length})</p>
            <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-white leading-none">
              {formatINR(ownBilledTotal)}
            </p>
            <p className="mt-1.5 text-[10.5px] text-[#EAD08B]">
              {todaysInvoices.length} created today
            </p>
          </div>
          <div className="rounded-xl bg-[#0B1B36]/55 px-3.5 py-3">
            <p className="text-[11px] text-slate-200">Your Receipts</p>
            <p className="mt-1 text-[20px] font-bold font-mono tabular-nums text-white leading-none">
              {formatINR(loggedTotal)}
            </p>
            <p className="mt-1.5 text-[10.5px] text-slate-200">
              {formatINR(todayCollected)} today
            </p>
          </div>
        </div>
      </div>

      <div className="px-4 py-5 space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('create_bill')}
            className="h-[88px] rounded-2xl bg-[#0B1B36] text-white p-4 flex flex-col justify-between text-left shadow-sm active:scale-[0.98] transition-transform"
          >
            <FilePlus2 className="w-5 h-5 text-[#EAD08B]" />
            <div>
              <p className="text-[14px] font-bold leading-tight">Create Bill</p>
              <p className="text-[11px] text-slate-300 mt-0.5">KG / BOX items</p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('payment_entry')}
            className="h-[88px] rounded-2xl bg-white border border-slate-200 text-[#0B1B36] p-4 flex flex-col justify-between text-left active:scale-[0.98] transition-transform"
          >
            <IndianRupee className="w-5 h-5 text-[#154090]" />
            <div>
              <p className="text-[14px] font-bold leading-tight">Record Payment</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Customer receipts</p>
            </div>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('customers')}
            className="h-12 rounded-xl bg-white border border-slate-200 px-3.5 flex items-center gap-2.5 text-left text-[12.5px] font-semibold text-[#0B1B36]"
          >
            <Users className="w-4 h-4 text-[#154090] shrink-0" />
            <span>Buyer Directory</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('stock')}
            className="h-12 rounded-xl bg-white border border-slate-200 px-3.5 flex items-center gap-2.5 text-left text-[12.5px] font-semibold text-[#0B1B36]"
          >
            <Package className="w-4 h-4 text-[#154090] shrink-0" />
            <span>Available Stock</span>
          </button>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
          <SectionTitle title="Your Account Access (Backend Enforced)" />
          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <div className="space-y-1">
              <p className="font-bold text-emerald-700">Permitted</p>
              <p className="text-slate-600">• Create customer bills</p>
              <p className="text-slate-600">• Record customer receipts</p>
              <p className="text-slate-600">• View own bills & stock</p>
            </div>
            <div className="space-y-1">
              <p className="font-bold text-rose-700">Restricted</p>
              <p className="text-slate-600">• Edit/delete bills or pays</p>
              <p className="text-slate-600">• Profit, expenses, reports</p>
              <p className="text-slate-600">• Admin roles & suppliers</p>
            </div>
          </div>
        </div>

        <section className="space-y-2.5">
          <SectionTitle
            title="Permitted Fish Stock (KG / BOX)"
            actionLabel="View All"
            onAction={() => onNavigate('stock')}
          />
          <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
            {stock.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-slate-500">
                No stock records available yet.
              </p>
            ) : (
              stock.slice(0, 4).map((item) => (
                <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#0B1B36] truncate">{item.species}</p>
                    <p className="text-[11px] text-slate-500">
                      1 BOX = {item.kgPerBox} KG · {formatINR(item.ratePerUnit)}/{item.unit}
                    </p>
                  </div>
                  <p className="text-[13.5px] font-bold font-mono tabular-nums text-[#0B1B36] shrink-0">
                    {item.quantity} {item.unit}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="space-y-2.5">
          <SectionTitle title="Your Activity Log (Timestamped)" />
          <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
            {invoices.length === 0 && payments.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-slate-500">
                No bills or receipts created under this account yet.
              </p>
            ) : (
              <>
                {invoices.slice(0, 5).map((inv) => (
                  <button
                    key={inv.invoiceNo}
                    type="button"
                    onClick={() => onOpenInvoice(inv)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-lg bg-[#EEF3FB] text-[#154090] flex items-center justify-center shrink-0">
                        <Receipt className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold text-[#0B1B36] truncate">
                          {inv.customerName}
                        </p>
                        <p className="text-[10.5px] text-slate-500 font-mono tabular-nums">
                          {inv.invoiceNo} · {inv.date} {inv.time}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-[13px] font-bold font-mono tabular-nums text-[#0B1B36]">
                        {formatINR(getInvoiceTotal(inv))}
                      </span>
                      <span className="text-[10px] text-slate-400">Read-only</span>
                    </div>
                  </button>
                ))}
                {payments.slice(0, 5).map((pay) => (
                  <div key={pay.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-800 truncate">
                        Receipt · {pay.partyName}
                      </p>
                      <p className="text-[10.5px] text-slate-500 font-mono">
                        {pay.mode} · {pay.date}
                      </p>
                    </div>
                    <span className="text-[13px] font-bold font-mono tabular-nums text-emerald-700 shrink-0">
                      +{formatINR(pay.amount)}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
