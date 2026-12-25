import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import { formatINR, getInvoiceTotal } from '../data/mockData';
import type {
  CustomerRecord,
  FishStockItem,
  InvoiceRecord,
  PaymentRecord,
  PurchaseLineDraft,
  ScreenId,
  StockUnit,
  SupplierRecord,
  UserRole,
} from '../types/snf';
import { BottomSheet, MobileAppBar } from '../components/common/PhoneUI';

export function CustomerManagementScreen({
  customers,
  invoices,
  payments,
  role,
  onAddCustomer,
  onUpdateConsent,
  onBack,
  onNavigate,
  onOpenInvoice,
  onShowToast,
}: {
  customers: CustomerRecord[];
  invoices: InvoiceRecord[];
  payments: PaymentRecord[];
  role: UserRole;
  onAddCustomer: (c: {
    name: string;
    shopName: string;
    businessType: string;
    phone: string;
    address: string;
    marketArea: string;
    whatsappConsent: boolean;
    smsConsent: boolean;
  }) => Promise<void>;
  onUpdateConsent: (
    customerId: string,
    consent: { whatsappConsent: boolean; smsConsent: boolean }
  ) => Promise<void>;
  onBack: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenInvoice: (inv: InvoiceRecord) => void;
  onShowToast: (msg: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | 'Due' | 'Overdue' | 'Clear'>('All');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [newName, setNewName] = useState('');
  const [newShopName, setNewShopName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newType, setNewType] = useState('Retail Counter');
  const [newWaConsent, setNewWaConsent] = useState(false);
  const [newSmsConsent, setNewSmsConsent] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      const matchQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.shopName || '').toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.marketArea.toLowerCase().includes(q);
      const matchFilter = filter === 'All' ? true : c.status === filter;
      return matchQuery && matchFilter;
    });
  }, [customers, query, filter]);

  const totalDue = customers.reduce((sum, c) => sum + c.outstandingDue, 0);

  const customerBills = selectedCustomer
    ? invoices.filter(
        (i) =>
          (i.customerId && i.customerId === selectedCustomer.id) ||
          i.customerName === selectedCustomer.name
      )
    : [];

  const customerPayments = selectedCustomer
    ? payments.filter(
        (p) =>
          p.partyType === 'Customer' &&
          ((p.customerId && p.customerId === selectedCustomer.id) ||
            p.partyName === selectedCustomer.name)
      )
    : [];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim() || !newArea.trim()) {
      onShowToast('Fill in customer name, mobile number, and area.');
      return;
    }
    setSaving(true);
    try {
      await onAddCustomer({
        name: newName.trim(),
        shopName: newShopName.trim(),
        businessType: newType,
        phone: newPhone.trim(),
        address: newAddress.trim(),
        marketArea: newArea.trim(),
        whatsappConsent: newWaConsent,
        smsConsent: newSmsConsent,
      });
      setNewName('');
      setNewShopName('');
      setNewPhone('');
      setNewAddress('');
      setNewArea('');
      setNewWaConsent(false);
      setNewSmsConsent(false);
      setSheetOpen(false);
      onShowToast('Customer saved to Cloud Firestore.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="Customer Management"
        subtitle={
          role === 'admin'
            ? `${customers.length} buyers · Pending ${formatINR(totalDue)}`
            : `${customers.length} buyers · Billing directory`
        }
        onBack={onBack}
        rightAction={
          role === 'admin' ? (
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="h-9 px-3 rounded-lg bg-[#0B1B36] text-[#EAD08B] text-[12px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          ) : null
        }
      />

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        <div className="h-11 rounded-xl bg-white border border-slate-200 px-3 flex items-center gap-2.5 focus-within:border-[#154090]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, shop, mobile, or area"
            className="w-full bg-transparent outline-none text-[13px] text-slate-900 placeholder:text-slate-400"
          />
        </div>

        {role === 'admin' ? (
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-200/75 rounded-xl">
            {(['All', 'Due', 'Overdue', 'Clear'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`h-8 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'bg-white text-[#0B1B36] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        ) : null}

        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-[13.5px] font-semibold text-slate-700">No customers found</p>
              <p className="mt-1 text-[12px] text-slate-500">
                {customers.length === 0
                  ? role === 'admin'
                    ? 'Tap + Add above to add your first customer.'
                    : 'Ask an Admin to add customers first.'
                  : 'Try another search term or status filter.'}
              </p>
            </div>
          ) : (
            filtered.map((c) => (
              <div key={c.id} className="p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(c)}
                  className="w-full text-left flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-[#0B1B36] truncate">{c.name}</h3>
                    <p className="mt-0.5 text-[11.5px] text-slate-500 truncate">
                      {c.shopName ? `${c.shopName} · ` : ''}
                      {c.marketArea}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {role === 'admin' ? (
                      <div className="text-right">
                        <p className="text-[14px] font-bold font-mono tabular-nums text-[#0B1B36]">
                          {formatINR(c.outstandingDue)}
                        </p>
                        <p
                          className={`text-[11px] font-semibold mt-0.5 ${
                            c.status === 'Overdue'
                              ? 'text-rose-700'
                              : c.status === 'Due'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {c.status}
                        </p>
                      </div>
                    ) : null}
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>

                {role === 'admin' ? (
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                    <div>
                      <p className="text-slate-400">Purchased</p>
                      <p className="font-mono font-semibold tabular-nums text-[#0B1B36]">
                        {formatINR(c.totalPurchase)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Paid</p>
                      <p className="font-mono font-semibold tabular-nums text-emerald-700">
                        {formatINR(c.totalPaid)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-slate-400">Pending</p>
                      <p className="font-mono font-semibold tabular-nums text-[#154090]">
                        {formatINR(c.outstandingDue)}
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-mono tabular-nums text-slate-500">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>{c.phone}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(c)}
                      className="text-[11.5px] font-semibold text-slate-600 px-2 py-1"
                    >
                      History
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('payment_entry')}
                      className="text-[11.5px] font-semibold text-[#154090] px-2 py-1"
                    >
                      Pay
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('create_bill')}
                      className="h-7 px-2.5 rounded-lg bg-[#EEF3FB] text-[#0B1B36] text-[11.5px] font-semibold"
                    >
                      Bill
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add Customer Sheet */}
      <BottomSheet open={sheetOpen} title="Add New Customer" onClose={() => setSheetOpen(false)}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Customer Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Ramesh Kumar"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 focus:border-[#154090] outline-none text-[13.5px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Shop Name</label>
            <input
              type="text"
              maxLength={100}
              value={newShopName}
              onChange={(e) => setNewShopName(e.target.value)}
              placeholder="e.g., Marina Fish Stall"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Mobile</label>
              <input
                type="tel"
                required
                minLength={8}
                maxLength={20}
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+91 98400 12345"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 outline-none text-[13px] font-mono"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Type</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value)}
                className="w-full h-11 px-2.5 rounded-xl border border-slate-300 bg-white outline-none text-[13px]"
              >
                <option>Retail Counter</option>
                <option>Hotel & Kitchen</option>
                <option>Restaurant Group</option>
                <option>Supermarket</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Market Area</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="Central Market"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Full Address</label>
            <input
              type="text"
              maxLength={180}
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="Stall 8, Harbour Road"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px]"
            />
          </div>
          <div className="bg-[#F3F5F9] rounded-xl p-3 space-y-2">
            <p className="text-[11px] font-bold text-[#0B1B36]">
              Automated Message Consent (Opt-In)
            </p>
            <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newWaConsent}
                onChange={(e) => setNewWaConsent(e.target.checked)}
                className="w-4 h-4 accent-[#154090]"
              />
              <span>Customer agreed to WhatsApp alerts</span>
            </label>
            <label className="flex items-center gap-2 text-[12px] text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={newSmsConsent}
                onChange={(e) => setNewSmsConsent(e.target.checked)}
                className="w-4 h-4 accent-[#154090]"
              />
              <span>Customer agreed to SMS alerts</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{saving ? 'Saving...' : 'Save Customer'}</span>
          </button>
        </form>
      </BottomSheet>

      {/* Customer Purchase & Payment History Sheet */}
      <BottomSheet
        open={Boolean(selectedCustomer)}
        title={selectedCustomer?.name || 'Customer Ledger'}
        onClose={() => setSelectedCustomer(null)}
      >
        {selectedCustomer ? (
          <div className="space-y-4">
            <div className="text-[12px] text-slate-600 space-y-1">
              {selectedCustomer.shopName ? (
                <p className="font-semibold text-[#0B1B36]">{selectedCustomer.shopName}</p>
              ) : null}
              <p>{selectedCustomer.phone} · {selectedCustomer.marketArea}</p>
              {selectedCustomer.address ? <p>{selectedCustomer.address}</p> : null}
            </div>

            {role === 'admin' ? (
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[#F3F5F9] p-3">
                  <p className="text-[10.5px] text-slate-500">Total Purchase</p>
                  <p className="mt-0.5 text-[13.5px] font-bold font-mono tabular-nums text-[#0B1B36]">
                    {formatINR(selectedCustomer.totalPurchase)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F3F5F9] p-3">
                  <p className="text-[10.5px] text-slate-500">Total Paid</p>
                  <p className="mt-0.5 text-[13.5px] font-bold font-mono tabular-nums text-emerald-700">
                    {formatINR(selectedCustomer.totalPaid)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0B1B36] p-3 text-white">
                  <p className="text-[10.5px] text-slate-300">Pending</p>
                  <p className="mt-0.5 text-[13.5px] font-bold font-mono tabular-nums text-[#EAD08B]">
                    {formatINR(selectedCustomer.outstandingDue)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-[11.5px] text-slate-500 bg-[#F3F5F9] rounded-xl px-3 py-2">
                Showing only bills and receipts created by your employee account.
              </p>
            )}

            {role === 'admin' ? (
              <div className="bg-[#F3F5F9] rounded-xl p-3 space-y-2 text-[11.5px]">
                <p className="font-bold text-[#0B1B36]">Notification Consent</p>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">WhatsApp Opt-In</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !selectedCustomer.whatsappConsent;
                      setSelectedCustomer({ ...selectedCustomer, whatsappConsent: next });
                      void onUpdateConsent(selectedCustomer.id, {
                        whatsappConsent: next,
                        smsConsent: Boolean(selectedCustomer.smsConsent),
                      }).then(() => onShowToast(`WhatsApp consent ${next ? 'recorded' : 'revoked'}.`));
                    }}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold ${
                      selectedCustomer.whatsappConsent
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {selectedCustomer.whatsappConsent ? 'Opted In' : 'Not Set'}
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-700">SMS Opt-In</span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !selectedCustomer.smsConsent;
                      setSelectedCustomer({ ...selectedCustomer, smsConsent: next });
                      void onUpdateConsent(selectedCustomer.id, {
                        whatsappConsent: Boolean(selectedCustomer.whatsappConsent),
                        smsConsent: next,
                      }).then(() => onShowToast(`SMS consent ${next ? 'recorded' : 'revoked'}.`));
                    }}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold ${
                      selectedCustomer.smsConsent
                        ? 'bg-[#EEF3FB] text-[#154090]'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {selectedCustomer.smsConsent ? 'Opted In' : 'Not Set'}
                  </button>
                </div>
              </div>
            ) : null}

            <div>
              <h4 className="text-[12.5px] font-bold text-[#0B1B36] mb-2">
                Purchase History ({customerBills.length})
              </h4>
              {customerBills.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-2">No bills recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl">
                  {customerBills.map((b) => (
                    <button
                      key={b.invoiceNo}
                      type="button"
                      onClick={() => {
                        setSelectedCustomer(null);
                        onOpenInvoice(b);
                      }}
                      className="w-full px-3 py-2.5 flex items-center justify-between text-left hover:bg-slate-50"
                    >
                      <div>
                        <p className="text-[12px] font-mono font-bold text-[#0B1B36]">{b.invoiceNo}</p>
                        <p className="text-[11px] text-slate-500">{b.date} · {b.paymentStatus}</p>
                      </div>
                      <span className="text-[12.5px] font-mono font-bold tabular-nums text-[#0B1B36]">
                        {formatINR(getInvoiceTotal(b))}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="text-[12.5px] font-bold text-[#0B1B36] mb-2">
                Payment History ({customerPayments.length})
              </h4>
              {customerPayments.length === 0 ? (
                <p className="text-[12px] text-slate-500 py-2">No payments recorded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl">
                  {customerPayments.map((p) => (
                    <div key={p.id} className="px-3 py-2.5 flex items-center justify-between">
                      <div>
                        <p className="text-[12px] font-semibold text-[#0B1B36]">{p.mode} · {p.invoiceRef}</p>
                        <p className="text-[11px] text-slate-500">{p.date}</p>
                      </div>
                      <span className="text-[12.5px] font-mono font-bold tabular-nums text-emerald-700">
                        +{formatINR(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}

export function SupplierManagementScreen({
  suppliers,
  onAddSupplier,
  onBack,
  onNavigate,
  onShowToast,
}: {
  suppliers: SupplierRecord[];
  onAddSupplier: (s: { name: string; harbor: string; phone: string; preferredUnit: StockUnit }) => Promise<void>;
  onBack: () => void;
  onNavigate: (screen: ScreenId) => void;
  onShowToast: (msg: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [harbor, setHarbor] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredUnit, setPreferredUnit] = useState<StockUnit>('KG');

  const filtered = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(query.toLowerCase()) ||
      s.primaryCatch.toLowerCase().includes(query.toLowerCase())
  );

  const totalPayable = suppliers.reduce((sum, s) => sum + s.payableBalance, 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !harbor.trim() || !phone.trim()) {
      onShowToast('Fill in supplier name, harbor, and phone.');
      return;
    }
    setSaving(true);
    try {
      await onAddSupplier({
        name: name.trim(),
        harbor: harbor.trim(),
        phone: phone.trim(),
        preferredUnit,
      });
      setName('');
      setHarbor('');
      setPhone('');
      setSheetOpen(false);
      onShowToast('Supplier saved to Cloud Firestore.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to save supplier.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="Supplier Management"
        subtitle="Admin only · Harbor & cold-hub vendors"
        onBack={onBack}
        rightAction={
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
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
            <p className="text-[11.5px] text-slate-300">Supplier payable</p>
            <p className="mt-1 text-[24px] font-bold font-mono tabular-nums text-[#EAD08B] leading-none">
              {formatINR(totalPayable)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('purchase_entry')}
            className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-[12px] font-semibold whitespace-nowrap shrink-0"
          >
            Purchase Entry
          </button>
        </div>

        <div className="h-11 rounded-xl bg-white border border-slate-200 px-3 flex items-center gap-2.5 focus-within:border-[#154090]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search supplier or fish variety"
            className="w-full bg-transparent outline-none text-[13px] text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center text-[12.5px] text-slate-500">
              No suppliers added yet. Tap + Add to register a vendor.
            </div>
          ) : (
            filtered.map((s) => (
              <div key={s.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-[#0B1B36] truncate">{s.name}</h3>
                    <p className="mt-0.5 text-[11.5px] text-slate-500">
                      {s.primaryCatch} · Default unit: <span className="font-semibold text-[#0B1B36]">{s.preferredUnit}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[13.5px] font-bold font-mono tabular-nums text-[#0B1B36]">
                      {formatINR(s.payableBalance)}
                    </p>
                    <p className={`text-[11px] font-semibold ${s.payableBalance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {s.payableBalance > 0 ? 'Payable' : 'Settled'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11.5px] text-slate-500 pt-1">
                  <span className="flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{s.harbor}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px]">{s.lastDelivery}</span>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('payment_entry')}
                    className="text-[11.5px] font-semibold text-[#154090] px-2 py-1"
                  >
                    Record Payout
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('purchase_entry')}
                    className="h-7 px-2.5 rounded-lg bg-[#EEF3FB] text-[#0B1B36] text-[11.5px] font-semibold"
                  >
                    New Lot
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <BottomSheet open={sheetOpen} title="Add Supplier" onClose={() => setSheetOpen(false)}>
        <form onSubmit={handleAdd} className="space-y-4">
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">Supplier Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Bayshore Boat Fleet"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">Harbor / Location</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={harbor}
              onChange={(e) => setHarbor(e.target.value)}
              placeholder="South Wharf Pier 2"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">Phone Number</label>
            <input
              type="tel"
              required
              minLength={8}
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 94420 55412"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px] font-mono"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">Default Unit</label>
            <div className="grid grid-cols-2 gap-2">
              {(['KG', 'BOX'] as StockUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setPreferredUnit(u)}
                  className={`h-11 rounded-xl font-bold text-[13px] border transition-colors ${
                    preferredUnit === u
                      ? 'bg-[#0B1B36] text-[#EAD08B] border-[#0B1B36]'
                      : 'bg-white text-slate-600 border-slate-300'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{saving ? 'Saving...' : 'Save Supplier'}</span>
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

export function FishStockScreen({
  stock,
  role,
  onAddStock,
  onInitDefaults,
  onUpdateConfig,
  onBack,
  onShowToast,
}: {
  stock: FishStockItem[];
  role: UserRole;
  onAddStock: (item: {
    species: string;
    grade: string;
    quantity: number;
    unit: StockUnit;
    kgPerBox: number;
    ratePerUnit: number;
    coldZone: string;
  }) => Promise<void>;
  onInitDefaults: () => Promise<void>;
  onUpdateConfig: (stockId: string, patch: { kgPerBox: number; ratePerUnit: number }) => Promise<void>;
  onBack: () => void;
  onShowToast: (msg: string) => void;
}) {
  const [unitFilter, setUnitFilter] = useState<'ALL' | StockUnit>('ALL');
  const [query, setQuery] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [configTarget, setConfigTarget] = useState<FishStockItem | null>(null);
  const [configKgPerBox, setConfigKgPerBox] = useState('15');
  const [configRate, setConfigRate] = useState('210');
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [species, setSpecies] = useState('Rohu');
  const [grade, setGrade] = useState('Standard Whole');
  const [quantity, setQuantity] = useState('0');
  const [unit, setUnit] = useState<StockUnit>('KG');
  const [kgPerBox, setKgPerBox] = useState('15');
  const [ratePerUnit, setRatePerUnit] = useState('210');
  const [coldZone, setColdZone] = useState('Bay A1');

  const filtered = useMemo(() => {
    return stock.filter((item) => {
      const unitOk = unitFilter === 'ALL' ? true : item.unit === unitFilter;
      const queryOk = item.species.toLowerCase().includes(query.toLowerCase());
      return unitOk && queryOk;
    });
  }, [stock, unitFilter, query]);

  const kgTotal = stock.filter((s) => s.unit === 'KG').reduce((sum, s) => sum + s.quantity, 0);
  const boxTotal = stock.filter((s) => s.unit === 'BOX').reduce((sum, s) => sum + s.quantity, 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!species.trim()) return;
    setSaving(true);
    try {
      await onAddStock({
        species: species.trim(),
        grade: grade.trim() || 'Standard Whole',
        quantity: Number(quantity) || 0,
        unit,
        kgPerBox: Number(kgPerBox) || 10,
        ratePerUnit: Number(ratePerUnit) || 0,
        coldZone: coldZone.trim() || 'Bay A1',
      });
      setSpecies('');
      setQuantity('0');
      setSheetOpen(false);
      onShowToast('Fish stock type added to Cloud Firestore.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to add stock.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfigSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configTarget) return;
    setSaving(true);
    try {
      await onUpdateConfig(configTarget.id, {
        kgPerBox: Number(configKgPerBox) || 10,
        ratePerUnit: Number(configRate) || 0,
      });
      setConfigTarget(null);
      onShowToast('Updated KG per BOX ratio and rate.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to update stock config.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="Fish Stock Management"
        subtitle="Rohu · Catla · Mrigal · KG & BOX only"
        onBack={onBack}
        rightAction={
          role === 'admin' ? (
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="h-9 px-3 rounded-lg bg-[#0B1B36] text-[#EAD08B] text-[12px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          ) : null
        }
      />

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-[#0B1B36] text-white rounded-2xl p-4">
            <p className="text-[11px] text-slate-300">Available KG Stock</p>
            <p className="mt-1 text-[24px] font-bold font-mono tabular-nums leading-none">
              {kgTotal} <span className="text-[12px] text-[#EAD08B]">KG</span>
            </p>
          </div>
          <div className="bg-[#154090] text-white rounded-2xl p-4">
            <p className="text-[11px] text-blue-100">Available BOX Stock</p>
            <p className="mt-1 text-[24px] font-bold font-mono tabular-nums leading-none">
              {boxTotal} <span className="text-[12px] text-[#EAD08B]">BOX</span>
            </p>
          </div>
        </div>

        <div className="h-11 rounded-xl bg-white border border-slate-200 px-3 flex items-center gap-2.5 focus-within:border-[#154090]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search fish type"
            className="w-full bg-transparent outline-none text-[13px] text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/75 rounded-xl">
          {([
            { id: 'ALL', label: 'All Units' },
            { id: 'KG', label: 'KG Only' },
            { id: 'BOX', label: 'BOX Only' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setUnitFilter(tab.id)}
              className={`h-8 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap ${
                unitFilter === tab.id
                  ? 'bg-white text-[#0B1B36] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-3">
              <p className="text-[13px] font-semibold text-slate-700">
                {stock.length === 0 ? 'No fish types configured yet' : 'No matching fish types'}
              </p>
              {stock.length === 0 && role === 'admin' ? (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={async () => {
                    setSeeding(true);
                    try {
                      await onInitDefaults();
                      onShowToast('Added Rohu, Catla, and Mrigal to stock.');
                    } catch (err) {
                      onShowToast(err instanceof Error ? err.message : 'Failed to initialize stock.');
                    } finally {
                      setSeeding(false);
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-[#0B1B36] text-[#EAD08B] text-[12.5px] font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  <span>Initialize Rohu, Catla & Mrigal</span>
                </button>
              ) : null}
            </div>
          ) : (
            filtered.map((item) => (
              <div key={item.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[14.5px] font-bold text-[#0B1B36] truncate">{item.species}</h3>
                    <p className="mt-0.5 text-[11.5px] text-slate-500">
                      {item.coldZone} · 1 BOX = {item.kgPerBox} KG · {item.freshness}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[16px] font-bold font-mono tabular-nums text-[#0B1B36]">
                      {item.quantity} <span className="text-[11.5px] font-semibold text-[#154090]">{item.unit}</span>
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatINR(item.ratePerUnit)}/{item.unit}
                    </p>
                  </div>
                </div>

                {role === 'admin' ? (
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                    <div>
                      <p className="text-slate-400">Purchased</p>
                      <p className="font-mono font-semibold tabular-nums text-[#0B1B36]">
                        {item.purchasedQty} {item.unit}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Sold</p>
                      <p className="font-mono font-semibold tabular-nums text-amber-700">
                        {item.soldQty} {item.unit}
                      </p>
                    </div>
                    <div className="flex items-end justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setConfigTarget(item);
                          setConfigKgPerBox(String(item.kgPerBox));
                          setConfigRate(String(item.ratePerUnit));
                        }}
                        className="inline-flex items-center gap-1 text-[#154090] font-semibold text-[11.5px]"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        <span>KG/BOX</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    <span>Billing unit: {item.unit} (KG &amp; BOX supported)</span>
                    <span className="font-medium text-slate-400">Read only</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add Fish Type Sheet */}
      <BottomSheet open={sheetOpen} title="Add Fish Type" onClose={() => setSheetOpen(false)}>
        <form onSubmit={handleAdd} className="space-y-3.5">
          <div className="flex gap-1.5">
            {['Rohu', 'Catla', 'Mrigal'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSpecies(preset)}
                className={`h-8 px-3 rounded-lg text-[11.5px] font-semibold border ${
                  species === preset
                    ? 'bg-[#0B1B36] text-[#EAD08B] border-[#0B1B36]'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Fish Type / Species</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={species}
              onChange={(e) => setSpecies(e.target.value)}
              placeholder="e.g., Rohu, Catla, Mrigal"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 outline-none text-[13.5px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Opening Stock</label>
              <input
                type="number"
                required
                min="0"
                step="0.5"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-[13.5px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Primary Unit</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl h-11">
                {(['KG', 'BOX'] as StockUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`rounded-lg text-[12px] font-bold ${
                      unit === u ? 'bg-[#0B1B36] text-[#EAD08B]' : 'text-slate-600'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">KG per BOX</label>
              <input
                type="number"
                required
                min="0.5"
                max="200"
                step="0.5"
                value={kgPerBox}
                onChange={(e) => setKgPerBox(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-[13.5px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Rate (₹/{unit})</label>
              <input
                type="number"
                required
                min="0"
                value={ratePerUnit}
                onChange={(e) => setRatePerUnit(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-[13.5px] outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Cold Zone</label>
              <input
                type="text"
                value={coldZone}
                onChange={(e) => setColdZone(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-[13px] outline-none"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1">Grade</label>
              <input
                type="text"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-[13px] outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>{saving ? 'Saving...' : 'Save Fish Type'}</span>
          </button>
        </form>
      </BottomSheet>

      {/* Configure KG per BOX & Rate Sheet */}
      <BottomSheet
        open={Boolean(configTarget)}
        title={`Configure ${configTarget?.species || ''}`}
        onClose={() => setConfigTarget(null)}
      >
        <form onSubmit={handleConfigSave} className="space-y-4">
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
              KG per BOX Conversion Ratio
            </label>
            <input
              type="number"
              required
              min="0.5"
              max="200"
              step="0.5"
              value={configKgPerBox}
              onChange={(e) => setConfigKgPerBox(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-[14px] outline-none"
            />
          </div>
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
              Selling Rate (₹ per {configTarget?.unit})
            </label>
            <input
              type="number"
              required
              min="0"
              value={configRate}
              onChange={(e) => setConfigRate(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-[14px] outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>Save Configuration</span>
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

export function PurchaseEntryScreen({
  suppliers,
  stock,
  onSavePurchase,
  onBack,
  onNavigate,
  onShowToast,
}: {
  suppliers: SupplierRecord[];
  stock: FishStockItem[];
  onSavePurchase: (input: {
    supplierId: string;
    supplierName: string;
    purchaseRef: string;
    arrivalDate: string;
    lines: { stockId: string; species: string; qty: number; unit: StockUnit; rate: number }[];
  }) => Promise<void>;
  onBack: () => void;
  onNavigate: (screen: ScreenId) => void;
  onShowToast: (msg: string) => void;
}) {
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [invoiceRef, setInvoiceRef] = useState(`PUR-${String(Date.now()).slice(-4)}`);
  const [arrivalDate, setArrivalDate] = useState(
    new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  );
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState<PurchaseLineDraft[]>(() =>
    stock.length > 0
      ? [
          {
            id: 'P1',
            stockId: stock[0].id,
            species: stock[0].species,
            qty: '25',
            unit: stock[0].unit,
            rate: String(stock[0].ratePerUnit),
          },
        ]
      : []
  );

  const activeSupplier = suppliers.find((s) => s.id === supplierId) ?? suppliers[0];

  const updateLine = (id: string, patch: Partial<PurchaseLineDraft>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const addLine = () => {
    if (stock.length === 0) {
      onShowToast('Add a fish stock type first.');
      return;
    }
    const nextItem = stock[lines.length % stock.length];
    setLines((prev) => [
      ...prev,
      {
        id: `P${Date.now()}`,
        stockId: nextItem.id,
        species: nextItem.species,
        qty: '10',
        unit: nextItem.unit,
        rate: String(nextItem.ratePerUnit),
      },
    ]);
  };

  const removeLine = (id: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  };

  const totalAmount = lines.reduce(
    (sum, l) => sum + (Number(l.qty) || 0) * (Number(l.rate) || 0),
    0
  );

  const handleSave = async () => {
    if (!activeSupplier) {
      onShowToast('Add a supplier first before recording a purchase.');
      return;
    }
    if (stock.length === 0 || lines.length === 0) {
      onShowToast('Add at least one fish stock type first.');
      return;
    }
    if (totalAmount <= 0) {
      onShowToast('Enter a valid quantity and rate before saving.');
      return;
    }
    setSaving(true);
    try {
      await onSavePurchase({
        supplierId: activeSupplier.id,
        supplierName: activeSupplier.name,
        purchaseRef: invoiceRef.trim() || `PUR-${Date.now()}`,
        arrivalDate: arrivalDate.trim(),
        lines: lines.map((l) => ({
          stockId: l.stockId,
          species: l.species,
          qty: Number(l.qty) || 0,
          unit: l.unit,
          rate: Number(l.rate) || 0,
        })),
      });
      onShowToast('Purchase recorded & stock updated atomically.');
      onNavigate('stock');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Failed to save purchase.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="Purchase Entry"
        subtitle="Transactional stock inward (KG & BOX)"
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        {suppliers.length === 0 || stock.length === 0 ? (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-[12.5px] text-amber-900">
            At least one supplier and one fish stock item are required before recording a purchase. Stock updates only inside a valid purchase transaction.
          </div>
        ) : null}

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3.5">
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">Supplier</label>
            <select
              value={activeSupplier?.id ?? ''}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-[13.5px] font-medium text-[#0B1B36] outline-none focus:border-[#154090]"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.harbor})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">Purchase Ref</label>
              <input
                type="text"
                value={invoiceRef}
                onChange={(e) => setInvoiceRef(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-[13px] outline-none focus:border-[#154090]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">Arrival Date</label>
              <input
                type="text"
                value={arrivalDate}
                onChange={(e) => setArrivalDate(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-[13px] outline-none focus:border-[#154090]"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-bold text-[#0B1B36]">Inward Catch Lots</h2>
            <button
              type="button"
              onClick={addLine}
              className="text-[12px] font-semibold text-[#154090] flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Lot</span>
            </button>
          </div>

          {lines.map((line, index) => (
            <div key={line.id} className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-slate-500">Lot {index + 1}</span>
                {lines.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => removeLine(line.id)}
                    aria-label="Remove lot"
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                ) : null}
              </div>

              <select
                value={line.stockId}
                onChange={(e) => {
                  const found = stock.find((s) => s.id === e.target.value);
                  if (found) {
                    updateLine(line.id, {
                      stockId: found.id,
                      species: found.species,
                      unit: found.unit,
                    });
                  }
                }}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-[13px] font-medium text-[#0B1B36] outline-none"
              >
                {stock.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.species} (Avail: {s.quantity} {s.unit} · {s.kgPerBox} KG/BOX)
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10.5px] font-medium text-slate-500 mb-1">Qty</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={line.qty}
                    onChange={(e) => updateLine(line.id, { qty: e.target.value })}
                    className="w-full h-10 px-2.5 rounded-lg border border-slate-300 font-mono tabular-nums text-[13px] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-slate-500 mb-1">Unit</label>
                  <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg h-10">
                    {(['KG', 'BOX'] as StockUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => updateLine(line.id, { unit: u })}
                        className={`rounded-md text-[11px] font-bold transition-colors ${
                          line.unit === u ? 'bg-[#0B1B36] text-[#EAD08B]' : 'text-slate-600'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-slate-500 mb-1">Rate (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={line.rate}
                    onChange={(e) => updateLine(line.id, { rate: e.target.value })}
                    className="w-full h-10 px-2.5 rounded-lg border border-slate-300 font-mono tabular-nums text-[13px] outline-none"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-slate-500">Purchase total</p>
          <p className="text-[18px] font-bold font-mono tabular-nums text-[#0B1B36] leading-tight">
            {formatINR(totalAmount)}
          </p>
        </div>
        <button
          type="button"
          disabled={saving || suppliers.length === 0 || stock.length === 0}
          onClick={handleSave}
          className="h-11 px-5 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[13.5px] flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          <span>{saving ? 'Updating...' : 'Save & Update Stock'}</span>
        </button>
      </div>
    </div>
  );
}
