import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Lock,
  MessageCircle,
  Printer,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import { formatINR, getInvoiceTotal } from '../data/mockData';
import { convertStockQty } from '../lib/snfService';
import { exportInvoicePdf } from '../lib/invoicePdf';
import {
  buildManualWhatsAppUrl,
  buildTemplateContextFromInvoice,
  renderNotificationTemplate,
} from '../lib/notificationTemplates';
import { sendViaProvider } from '../lib/notificationsClient';
import type {
  BillLineItem,
  CompanySettings,
  CustomerRecord,
  FishStockItem,
  InvoiceRecord,
  NotificationChannel,
  NotificationEventType,
  NotificationLogRecord,
  NotificationSettings,
  PaymentRecord,
  ScreenId,
  StockUnit,
  SupplierRecord,
  UserRole,
} from '../types/snf';
import {
  BottomSheet,
  InvoiceLogoMark,
  MobileAppBar,
  SectionTitle,
} from '../components/common/PhoneUI';

export function CreateBillScreen({
  customers,
  stock,
  companySettings,
  role,
  staffName,
  onBack,
  onSaveBill,
  onShowToast,
}: {
  customers: CustomerRecord[];
  stock: FishStockItem[];
  companySettings: CompanySettings;
  role: UserRole;
  staffName: string;
  onBack: () => void;
  onSaveBill: (input: {
    customerId: string;
    customerName: string;
    customerPhone: string;
    customerArea: string;
    paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Credit';
    paidAmount: number;
    notes?: string;
    createdByName: string;
    items: BillLineItem[];
  }) => Promise<void>;
  onShowToast: (msg: string) => void;
}) {
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [paymentMode, setPaymentMode] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Credit'>('UPI');
  const [paidNow, setPaidNow] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [lines, setLines] = useState<BillLineItem[]>(() =>
    stock.length > 0
      ? [
          {
            id: 'BL-1',
            stockId: stock[0].id,
            species: stock[0].species,
            qty: stock[0].unit === 'BOX' ? 1 : 10,
            unit: stock[0].unit,
            rate: stock[0].ratePerUnit,
          },
        ]
      : []
  );

  const customer = customers.find((c) => c.id === customerId) ?? customers[0];
  const subtotal = Math.round(lines.reduce((sum, l) => sum + l.qty * l.rate, 0) * 100) / 100;
  const computedPaid =
    paymentMode === 'Credit'
      ? 0
      : Math.min(Math.max(0, Number(paidNow) || 0), subtotal);
  const pendingBalance = Math.max(0, Math.round((subtotal - computedPaid) * 100) / 100);

  // Check aggregated stock availability per stockId
  const stockShortage = (() => {
    const neededMap = new Map<string, number>();
    for (const line of lines) {
      if (line.qty <= 0) continue;
      const item = stock.find((s) => s.id === line.stockId);
      if (!item) continue;
      const converted = convertStockQty(line.qty, line.unit, item.unit, item.kgPerBox);
      neededMap.set(item.id, (neededMap.get(item.id) || 0) + converted);
    }
    for (const [sid, needed] of neededMap.entries()) {
      const item = stock.find((s) => s.id === sid);
      if (item && needed > item.quantity) {
        return `Insufficient ${item.species}: need ${needed} ${item.unit}, available ${item.quantity} ${item.unit}.`;
      }
    }
    return null;
  })();

  const addLine = () => {
    if (stock.length === 0) {
      onShowToast('No fish stock items available yet.');
      return;
    }
    const nextItem = stock[lines.length % stock.length];
    setLines((prev) => [
      ...prev,
      {
        id: `BL-${Date.now()}`,
        stockId: nextItem.id,
        species: nextItem.species,
        qty: nextItem.unit === 'BOX' ? 1 : 10,
        unit: nextItem.unit,
        rate: nextItem.ratePerUnit,
      },
    ]);
  };

  const updateLine = (id: string, patch: Partial<BillLineItem>) => {
    setInlineError(null);
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const removeLine = (id: string) => {
    setInlineError(null);
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  };

  const handleSave = async () => {
    setInlineError(null);
    if (!customer) {
      onShowToast('Select a wholesale buyer first.');
      return;
    }
    const validLines = lines.filter((l) => l.qty > 0);
    if (validLines.length === 0) {
      onShowToast('Add at least one item with quantity greater than 0.');
      return;
    }
    if (stockShortage) {
      setInlineError(stockShortage);
      onShowToast(stockShortage);
      return;
    }
    setSaving(true);
    try {
      await onSaveBill({
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        customerArea: customer.marketArea,
        paymentMode,
        paidAmount: computedPaid,
        notes: notes.trim() || undefined,
        createdByName: staffName,
        items: validLines,
      });
      onShowToast('Unique bill saved & stock updated atomically.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save bill.';
      setInlineError(msg);
      onShowToast(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="Create Bill"
        subtitle={`${role === 'admin' ? 'Admin' : 'Employee'} billing · KG & BOX only`}
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        <div className="rounded-2xl overflow-hidden border border-[#D8B45B]/35 shadow-sm">
          <div className="bg-[#0B1B36] text-white px-3.5 py-2.5 flex items-center gap-3">
            <InvoiceLogoMark
              logoDataUrl={companySettings.logoDataUrl}
              companyName={companySettings.companyName || 'SUGA NATIONAL FISH'}
              size={38}
              tone="dark"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-semibold tracking-[0.16em] text-[#EAD08B] uppercase">
                Brand: {companySettings.brandName || 'SNF'}
              </p>
              <p className="text-[13px] font-bold truncate leading-tight">
                {companySettings.companyName || 'SUGA NATIONAL FISH'}
              </p>
            </div>
            <span className="text-[10px] font-mono text-slate-300 shrink-0">Auto Bill #</span>
          </div>
          <div className="h-[3px] bg-[#154090]" />
          <div className="h-[2px] bg-[#D8B45B]" />
        </div>

        {inlineError || stockShortage ? (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl px-3.5 py-2.5 text-[12px] text-rose-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{inlineError || stockShortage}</span>
          </div>
        ) : null}

        {customers.length === 0 || stock.length === 0 ? (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-[12.5px] text-amber-900">
            At least one buyer and one stock item in Firestore are required to create a bill.
          </div>
        ) : null}

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3">
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
              Select Buyer
            </label>
            <select
              value={customer?.id ?? ''}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-[13.5px] font-semibold text-[#0B1B36] outline-none focus:border-[#154090]"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.marketArea}
                </option>
              ))}
            </select>
          </div>
          {customer ? (
            <div className="flex items-center justify-between text-[11.5px] text-slate-500 pt-0.5">
              <span>{customer.phone}</span>
              {role === 'admin' ? (
                <span className="font-mono tabular-nums">
                  Prior due: <strong className="text-[#0B1B36]">{formatINR(customer.outstandingDue)}</strong>
                </span>
              ) : (
                <span>{customer.marketArea}</span>
              )}
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          <SectionTitle title="Bill Items (KG / BOX)" actionLabel="+ Add Fish" onAction={addLine} />
          {lines.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-[12.5px] text-slate-500 border border-slate-200/80">
              Tap + Add Fish to include KG or BOX items.
            </div>
          ) : (
            lines.map((line) => {
              const selectedStock = stock.find((s) => s.id === line.stockId);
              const convertedDeduct = selectedStock
                ? convertStockQty(line.qty, line.unit, selectedStock.unit, selectedStock.kgPerBox)
                : line.qty;
              const lineShort = selectedStock ? convertedDeduct > selectedStock.quantity : false;

              return (
                <div
                  key={line.id}
                  className={`bg-white rounded-2xl p-3.5 border space-y-3 ${
                    lineShort ? 'border-rose-300' : 'border-slate-200/80'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <select
                      value={line.stockId}
                      onChange={(e) => {
                        const found = stock.find((s) => s.id === e.target.value);
                        if (found) {
                          updateLine(line.id, {
                            stockId: found.id,
                            species: found.species,
                            unit: found.unit,
                            rate: found.ratePerUnit,
                          });
                        }
                      }}
                      className="flex-1 h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-[13px] font-semibold text-[#0B1B36] outline-none"
                    >
                      {stock.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.species} · Avail: {s.quantity} {s.unit} ({s.kgPerBox} KG/BOX)
                        </option>
                      ))}
                    </select>
                    {lines.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeLine(line.id)}
                        aria-label="Remove item"
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-rose-50 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-medium text-slate-500 mb-1">Qty</label>
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        value={line.qty}
                        onChange={(e) => updateLine(line.id, { qty: Math.max(0, Number(e.target.value)) })}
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
                        onChange={(e) => updateLine(line.id, { rate: Math.max(0, Number(e.target.value)) })}
                        className="w-full h-10 px-2.5 rounded-lg border border-slate-300 font-mono tabular-nums text-[13px] outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11.5px] pt-1 border-t border-slate-100 gap-2">
                    <span className={lineShort ? 'text-rose-700 font-medium' : 'text-slate-500'}>
                      {selectedStock && line.unit !== selectedStock.unit
                        ? `Deducts ${convertedDeduct} ${selectedStock.unit} (1 BOX = ${selectedStock.kgPerBox} KG)`
                        : `${line.qty} ${line.unit} × ${formatINR(line.rate)}`}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-[#0B1B36] shrink-0">
                      {formatINR(line.qty * line.rate)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3">
          <label className="block text-[12px] font-semibold text-slate-700">Payment Mode</label>
          <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
            {(['Cash', 'UPI', 'Bank Transfer', 'Credit'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPaymentMode(m)}
                className={`h-8 rounded-lg text-[10.5px] font-semibold transition-colors whitespace-nowrap ${
                  paymentMode === m ? 'bg-[#0B1B36] text-[#EAD08B]' : 'text-slate-600'
                }`}
              >
                {m === 'Bank Transfer' ? 'Bank' : m}
              </button>
            ))}
          </div>
          {paymentMode !== 'Credit' ? (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11.5px] font-medium text-slate-600">
                  Paid Now (₹)
                </label>
                <button
                  type="button"
                  onClick={() => setPaidNow(String(subtotal))}
                  className="text-[11px] font-semibold text-[#154090]"
                >
                  Mark Full Paid
                </button>
              </div>
              <input
                type="number"
                min="0"
                max={subtotal}
                value={paidNow}
                onChange={(e) => setPaidNow(e.target.value)}
                placeholder="0"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono tabular-nums text-[13.5px] outline-none focus:border-[#154090]"
              />
            </div>
          ) : null}
          <div>
            <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
              Dispatch Note (Optional)
            </label>
            <input
              type="text"
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Packed with crushed block ice"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-[12.5px] outline-none"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-1 text-[12px]">
            <div className="flex justify-between text-slate-600">
              <span>Bill Total</span>
              <span className="font-mono tabular-nums font-bold text-[#0B1B36]">{formatINR(subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Paid Amount</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-700">{formatINR(computedPaid)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span className="text-[#0B1B36]">Pending Balance</span>
              <span className="font-mono tabular-nums text-[#154090]">{formatINR(pendingBalance)}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="shrink-0 bg-white border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-slate-500">
            Total · <span className="text-[#154090] font-semibold">Due {formatINR(pendingBalance)}</span>
          </p>
          <p className="text-[18px] font-bold font-mono tabular-nums text-[#0B1B36] leading-tight">
            {formatINR(subtotal)}
          </p>
        </div>
        <button
          type="button"
          disabled={saving || !customer || lines.length === 0 || Boolean(stockShortage)}
          onClick={handleSave}
          className="h-11 px-4 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[13px] flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          <span>{saving ? 'Saving...' : 'Save & Preview'}</span>
        </button>
      </div>
    </div>
  );
}

export function InvoicePreviewScreen({
  invoice,
  customers,
  companySettings,
  notificationSettings,
  staffName,
  role,
  onLogNotification,
  onBack,
  onNavigate,
  onShowToast,
}: {
  invoice: InvoiceRecord | null;
  customers: CustomerRecord[];
  companySettings: CompanySettings;
  notificationSettings: NotificationSettings;
  staffName: string;
  role: UserRole;
  onLogNotification: (entry: {
    channel: NotificationChannel;
    eventType: NotificationEventType;
    customerId?: string;
    customerName: string;
    recipientPhone: string;
    invoiceRef?: string;
    messagePreview: string;
    status: NotificationLogRecord['status'];
    provider?: string;
    providerMessageId?: string;
    errorReason?: string;
    consentVerified: boolean;
    sentByName: string;
  }) => Promise<void>;
  onBack: () => void;
  onNavigate: (screen: ScreenId) => void;
  onShowToast: (msg: string) => void;
}) {
  const [exportingPdf, setExportingPdf] = useState<'download' | 'share' | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyEvent, setNotifyEvent] = useState<NotificationEventType>('invoice_share');
  const [sendingApi, setSendingApi] = useState(false);

  if (!invoice) {
    return (
      <div className="h-full flex flex-col bg-[#F3F5F9]">
        <MobileAppBar title="Invoice Preview" onBack={onBack} />
        <div className="flex-1 flex items-center justify-center p-6 text-center">
          <div>
            <p className="text-[14px] font-semibold text-[#0B1B36]">No invoice selected</p>
            <p className="mt-1 text-[12px] text-slate-500">Create a bill or tap a recent bill to preview it here.</p>
          </div>
        </div>
      </div>
    );
  }

  const companyName = companySettings.companyName || 'SUGA NATIONAL FISH';
  const brandName = companySettings.brandName || 'SNF';
  const hasLogo = Boolean(
    companySettings.logoDataUrl && companySettings.logoDataUrl.trim().startsWith('data:image/')
  );
  const total = getInvoiceTotal(invoice);
  const paidAmount = Math.max(0, Math.min(invoice.paidAmount, total));
  const pendingBalance = Math.max(0, Math.round((total - paidAmount) * 100) / 100);
  const matchedCustomer = customers.find(
    (c) => (invoice.customerId && c.id === invoice.customerId) || c.name === invoice.customerName
  );
  const waConsent = Boolean(matchedCustomer?.whatsappConsent);
  const notifyMessage = renderNotificationTemplate(
    notificationSettings.templates[notifyEvent] || '',
    buildTemplateContextFromInvoice(invoice, companySettings)
  );
  const manualWaUrl = buildManualWhatsAppUrl(invoice.customerPhone, notifyMessage);

  const handleManualWaShare = async () => {
    await onLogNotification({
      channel: 'whatsapp',
      eventType: notifyEvent,
      customerId: matchedCustomer?.id || invoice.customerId,
      customerName: invoice.customerName,
      recipientPhone: invoice.customerPhone,
      invoiceRef: invoice.invoiceNo,
      messagePreview: notifyMessage,
      status: 'manual_shared',
      provider: 'Manual WhatsApp Share (wa.me)',
      consentVerified: waConsent,
      sentByName: staffName,
    });
    onShowToast('WhatsApp share opened. Review message and tap Send in WhatsApp.');
  };

  const handleApiSend = async () => {
    if (!waConsent) {
      await onLogNotification({
        channel: 'whatsapp',
        eventType: notifyEvent,
        customerId: matchedCustomer?.id || invoice.customerId,
        customerName: invoice.customerName,
        recipientPhone: invoice.customerPhone,
        invoiceRef: invoice.invoiceNo,
        messagePreview: notifyMessage,
        status: 'blocked_no_consent',
        errorReason: 'Customer WhatsApp consent not recorded.',
        consentVerified: false,
        sentByName: staffName,
      });
      onShowToast('Customer opt-in consent is required for automated WhatsApp API messages.');
      return;
    }
    setSendingApi(true);
    try {
      const res = await sendViaProvider({
        channel: 'whatsapp',
        eventType: notifyEvent,
        recipientPhone: invoice.customerPhone,
        message: notifyMessage,
        consentConfirmed: true,
      });
      await onLogNotification({
        channel: 'whatsapp',
        eventType: notifyEvent,
        customerId: matchedCustomer?.id || invoice.customerId,
        customerName: invoice.customerName,
        recipientPhone: invoice.customerPhone,
        invoiceRef: invoice.invoiceNo,
        messagePreview: notifyMessage,
        status: res.status,
        provider: res.provider,
        providerMessageId: res.providerMessageId,
        errorReason: res.error,
        consentVerified: true,
        sentByName: staffName,
      });
      if (res.ok) {
        onShowToast(`Accepted by provider (ID: ${res.providerMessageId}).`);
      } else {
        onShowToast(res.error || 'Provider did not send message. Use manual WhatsApp share.');
      }
    } finally {
      setSendingApi(false);
    }
  };

  const handlePdf = async (mode: 'download' | 'share') => {
    setExportingPdf(mode);
    try {
      const outcome = await exportInvoicePdf(invoice, companySettings, mode);
      onShowToast(
        outcome === 'shared'
          ? `Invoice ${invoice.invoiceNo} PDF shared.`
          : `Invoice ${invoice.invoiceNo} PDF downloaded.`
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      onShowToast(err instanceof Error ? err.message : 'Could not generate invoice PDF.');
    } finally {
      setExportingPdf(null);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#E8EDF5]">
      <div className="no-print">
        <MobileAppBar
          title="Invoice Preview"
          subtitle={invoice.invoiceNo}
          onBack={onBack}
          rightAction={
            <button
              type="button"
              disabled={Boolean(exportingPdf)}
              onClick={() => void handlePdf('share')}
              aria-label="Share invoice PDF"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-[#0B1B36] hover:bg-slate-100 disabled:opacity-50"
            >
              {exportingPdf === 'share' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
            </button>
          }
        />
      </div>

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-3">
        {!hasLogo && role === 'admin' ? (
          <div className="no-print rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 flex items-center justify-between gap-2 text-[11px] text-amber-900">
            <span>Temporary logo placeholder shown. Upload your official logo.</span>
            <button
              type="button"
              onClick={() => onNavigate('company_settings')}
              className="font-bold text-[#154090] whitespace-nowrap shrink-0 underline"
            >
              Upload
            </button>
          </div>
        ) : null}

        <div
          id="snf-printable-invoice"
          className="bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-200/90"
        >
          {/* Branded Navy Header with Royal Blue + Gold Accent Strips */}
          <div className="bg-[#0B1B36] text-white p-4">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <InvoiceLogoMark
                  logoDataUrl={companySettings.logoDataUrl}
                  companyName={companyName}
                  size={48}
                  tone="dark"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[9px] font-semibold tracking-[0.16em] text-[#EAD08B] uppercase">
                    Tax / Wholesale Invoice · {brandName}
                  </p>
                  <h2 className="text-[14.5px] font-bold tracking-tight leading-snug mt-0.5 break-words">
                    {companyName}
                  </h2>
                  {companySettings.gstNumber ? (
                    <p className="text-[9.5px] font-mono text-[#EAD08B] mt-0.5">
                      GST: {companySettings.gstNumber}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-[9px] text-slate-300 uppercase tracking-wider">Invoice No.</p>
                <p className="text-[11px] font-mono tabular-nums text-[#EAD08B] font-bold">
                  {invoice.invoiceNo}
                </p>
                <p className="text-[10px] text-slate-200 mt-0.5">{invoice.date}</p>
                {invoice.time ? (
                  <p className="text-[9.5px] text-slate-400">{invoice.time}</p>
                ) : null}
              </div>
            </div>
            <p className="mt-2.5 pt-2 border-t border-white/10 text-[10px] text-slate-300 leading-relaxed">
              {[companySettings.address, companySettings.phone, companySettings.email]
                .filter(Boolean)
                .join('  ·  ')}
            </p>
          </div>
          <div className="h-1 bg-[#154090]" />
          <div className="h-[2px] bg-[#D8B45B]" />

          <div className="p-4 space-y-4">
            {/* Customer & Payment Status */}
            <div className="bg-[#F3F5F9] rounded-xl p-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[9.5px] font-bold tracking-wider uppercase text-[#154090]">
                  Billed To
                </p>
                <p className="mt-0.5 text-[13.5px] font-bold text-[#0B1B36] break-words">
                  {invoice.customerName}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-slate-700 mt-0.5">
                  {invoice.customerPhone || '—'}
                </p>
                {invoice.customerArea ? (
                  <p className="text-[10.5px] text-slate-500 mt-0.5">{invoice.customerArea}</p>
                ) : null}
              </div>
              <div className="text-right shrink-0">
                <p className="text-[9.5px] font-bold tracking-wider uppercase text-[#154090]">
                  Status
                </p>
                <p
                  className={`mt-0.5 text-[12.5px] font-bold ${
                    invoice.paymentStatus === 'Paid'
                      ? 'text-emerald-700'
                      : invoice.paymentStatus === 'Partial'
                      ? 'text-amber-700'
                      : 'text-rose-700'
                  }`}
                >
                  {invoice.paymentStatus}
                </p>
                <p className="text-[10.5px] text-slate-600">{invoice.paymentMode}</p>
              </div>
            </div>

            {/* Line Items Table — Fish Name, Quantity (KG or BOX), Rate, Total */}
            <div>
              <div className="grid grid-cols-12 pb-2 px-1 text-[9.5px] font-bold uppercase tracking-wider text-[#0B1B36] border-b-2 border-[#0B1B36]">
                <span className="col-span-5">Fish Name</span>
                <span className="col-span-2 text-right">Qty</span>
                <span className="col-span-2 text-right">Rate</span>
                <span className="col-span-3 text-right">Total</span>
              </div>
              <div className="divide-y divide-slate-100">
                {invoice.items.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 py-2.5 px-1 items-center text-[11px]"
                  >
                    <span className="col-span-5 font-semibold text-[#0B1B36] pr-1 break-words">
                      {item.species}
                    </span>
                    <span className="col-span-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {item.qty} {item.unit === 'BOX' ? 'BOX' : 'KG'}
                    </span>
                    <span className="col-span-2 text-right font-mono tabular-nums text-slate-600">
                      {item.rate.toLocaleString('en-IN')}
                    </span>
                    <span className="col-span-3 text-right font-mono tabular-nums font-bold text-[#0B1B36]">
                      {(item.qty * item.rate).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals Block */}
            <div className="pt-2.5 border-t border-slate-200 space-y-1.5 text-[12px]">
              <div className="flex justify-between text-slate-700 px-1">
                <span className="font-medium">Invoice Total</span>
                <span className="font-mono tabular-nums font-bold text-[#0B1B36]">
                  {formatINR(total)}
                </span>
              </div>
              <div className="flex justify-between text-slate-700 px-1">
                <span className="font-medium">Paid Amount ({invoice.paymentMode})</span>
                <span className="font-mono tabular-nums font-semibold text-emerald-700">
                  {formatINR(paidAmount)}
                </span>
              </div>
              <div className="flex justify-between items-center rounded-xl bg-[#154090] text-white px-3 py-2.5 mt-1">
                <span className="text-[12.5px] font-bold">Pending Balance</span>
                <span className="font-mono tabular-nums text-[14px] font-bold text-[#EAD08B]">
                  {formatINR(pendingBalance)}
                </span>
              </div>
            </div>

            {invoice.notes ? (
              <p className="text-[10.5px] text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
                <strong className="text-[#0B1B36]">Note: </strong>
                {invoice.notes}
              </p>
            ) : null}

            <div className="pt-3 flex items-end justify-between text-[10px] text-slate-500">
              <span>Prepared by {invoice.createdBy}</span>
              <span className="border-t border-slate-300 pt-1 px-2 text-[#0B1B36] font-semibold">
                For {companyName}
              </span>
            </div>

            <div className="pt-2 border-t border-[#D8B45B]/50 text-center space-y-0.5">
              <p className="text-[10px] font-bold text-[#0B1B36]">
                {companyName} ({brandName})
              </p>
              {companySettings.footerNote ? (
                <p className="text-[9.5px] text-slate-500">{companySettings.footerNote}</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="no-print shrink-0 bg-white border-t border-slate-200 px-4 py-3 grid grid-cols-4 gap-1.5">
        <button
          type="button"
          disabled={Boolean(exportingPdf)}
          onClick={() => void handlePdf('download')}
          className="h-11 rounded-xl border border-slate-300 text-[#0B1B36] text-[11px] font-semibold flex items-center justify-center gap-1 disabled:opacity-50"
        >
          {exportingPdf === 'download' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span>PDF</span>
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="h-11 rounded-xl border border-slate-300 text-[#0B1B36] text-[11px] font-semibold flex items-center justify-center gap-1"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print</span>
        </button>
        <button
          type="button"
          onClick={() => setNotifyOpen(true)}
          className="h-11 rounded-xl bg-emerald-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>WhatsApp</span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('payment_entry')}
          className="h-11 rounded-xl bg-[#0B1B36] text-[#EAD08B] text-[11px] font-semibold whitespace-nowrap"
        >
          Pay
        </button>
      </div>

      <BottomSheet
        open={notifyOpen}
        title="Share Invoice via WhatsApp"
        onClose={() => setNotifyOpen(false)}
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-1.5">
            {([
              { id: 'invoice_share', label: 'Invoice Share' },
              { id: 'order_confirmation', label: 'Order Confirm' },
              { id: 'order_status', label: 'Status Update' },
              { id: 'payment_reminder', label: 'Pay Reminder' },
            ] as const).map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => setNotifyEvent(ev.id)}
                className={`h-9 rounded-xl text-[11.5px] font-semibold border ${
                  notifyEvent === ev.id
                    ? 'bg-[#0B1B36] text-[#EAD08B] border-[#0B1B36]'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {ev.label}
              </button>
            ))}
          </div>

          <pre className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed bg-[#F3F5F9] border border-slate-200 rounded-xl p-3 text-[#0B1B36]">
            {notifyMessage}
          </pre>

          <p className="text-[11px] text-slate-600">
            Recipient: <strong className="font-mono">{invoice.customerPhone || 'No mobile number'}</strong> · Consent:{' '}
            <strong>{waConsent ? 'Opted In' : 'Not Recorded'}</strong>
          </p>

          {manualWaUrl ? (
            <a
              href={manualWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void handleManualWaShare()}
              className="w-full h-11 rounded-xl bg-emerald-700 text-white text-[13px] font-semibold flex items-center justify-center gap-2 hover:bg-emerald-800"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Share Manually in WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
          ) : (
            <p className="text-[11.5px] text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              Customer mobile number is missing or invalid for WhatsApp sharing.
            </p>
          )}

          {notificationSettings.whatsappEnabled && notificationSettings.events[notifyEvent] ? (
            <button
              type="button"
              disabled={sendingApi}
              onClick={() => void handleApiSend()}
              className="w-full h-11 rounded-xl bg-[#0B1B36] text-[#EAD08B] text-[12.5px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {sendingApi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{sendingApi ? 'Sending via API...' : 'Send via WhatsApp Business API'}</span>
            </button>
          ) : (
            <p className="text-[11px] text-slate-500 text-center">
              Automated API dispatch is disabled by Admin for this event. Manual WhatsApp share remains available.
            </p>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}

export function PaymentEntryScreen({
  customers,
  suppliers,
  payments,
  role,
  staffName,
  onAddPayment,
  onBack,
  onShowToast,
}: {
  customers: CustomerRecord[];
  suppliers: SupplierRecord[];
  payments: PaymentRecord[];
  role: UserRole;
  staffName: string;
  onAddPayment: (p: {
    customerId?: string;
    partyName: string;
    partyType: 'Customer' | 'Supplier';
    invoiceRef: string;
    amount: number;
    mode: 'Cash' | 'UPI' | 'Bank Transfer';
    recordedByName: string;
  }) => Promise<void>;
  onBack: () => void;
  onShowToast: (msg: string) => void;
}) {
  const [partyType, setPartyType] = useState<'Customer' | 'Supplier'>('Customer');
  const activePartyType: 'Customer' | 'Supplier' = role === 'admin' ? partyType : 'Customer';
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<'Cash' | 'UPI' | 'Bank Transfer'>('UPI');
  const [refNo, setRefNo] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedCustomer =
    activePartyType === 'Customer'
      ? customers.find((c) => c.id === selectedPartyId) ?? customers[0]
      : undefined;
  const selectedSupplier =
    activePartyType === 'Supplier'
      ? suppliers.find((s) => s.id === selectedPartyId) ?? suppliers[0]
      : undefined;

  const activePartyId =
    activePartyType === 'Customer' ? selectedCustomer?.id ?? '' : selectedSupplier?.id ?? '';
  const activePartyName =
    activePartyType === 'Customer' ? selectedCustomer?.name ?? '' : selectedSupplier?.name ?? '';

  const numericAmount = Number(amount) || 0;
  const exceedsDue =
    activePartyType === 'Customer' &&
    selectedCustomer &&
    selectedCustomer.outstandingDue > 0 &&
    numericAmount > selectedCustomer.outstandingDue;

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePartyId || !activePartyName) {
      onShowToast('Add a party record first before recording a payment.');
      return;
    }
    if (numericAmount <= 0) {
      onShowToast('Enter a valid amount greater than ₹0.');
      return;
    }
    setSaving(true);
    try {
      await onAddPayment({
        customerId: activePartyType === 'Customer' ? activePartyId : undefined,
        partyName: activePartyName,
        partyType: activePartyType,
        invoiceRef: refNo.trim() || 'MANUAL',
        amount: numericAmount,
        mode,
        recordedByName: staffName,
      });
      setAmount('');
      setRefNo('');
      onShowToast(
        activePartyType === 'Customer'
          ? 'Payment recorded & customer balance updated safely.'
          : 'Supplier payout saved to Cloud Firestore.'
      );
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not save payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="Payment Entry"
        subtitle={
          role === 'admin'
            ? 'Customer receipts & supplier payouts'
            : 'Customer receipts (Create-only)'
        }
        onBack={onBack}
      />

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        <form
          onSubmit={handleRecord}
          className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-4"
        >
          {role === 'admin' ? (
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
              {(['Customer', 'Supplier'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setPartyType(t);
                    setSelectedPartyId('');
                  }}
                  className={`h-9 rounded-lg text-[12.5px] font-semibold transition-colors ${
                    activePartyType === t ? 'bg-[#0B1B36] text-[#EAD08B]' : 'text-slate-600'
                  }`}
                >
                  {t === 'Customer' ? 'Customer Receipt' : 'Supplier Payout'}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[12px] font-semibold text-[#154090]">
              Employee access: Customer payment receipts only. Saved entries cannot be edited or deleted.
            </p>
          )}

          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
              {activePartyType === 'Customer' ? 'Buyer' : 'Supplier'}
            </label>
            <select
              value={activePartyId}
              onChange={(e) => setSelectedPartyId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-[13.5px] font-medium text-[#0B1B36] outline-none focus:border-[#154090]"
            >
              {activePartyType === 'Customer' ? (
                customers.length === 0 ? (
                  <option value="">No customers yet</option>
                ) : (
                  customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.shopName ? ` (${c.shopName})` : ''}
                      {role === 'admin' ? ` · Due ${formatINR(c.outstandingDue)}` : ` · ${c.marketArea}`}
                    </option>
                  ))
                )
              ) : suppliers.length === 0 ? (
                <option value="">No suppliers yet</option>
              ) : (
                suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.harbor}
                  </option>
                ))
              )}
            </select>

            {selectedCustomer && role === 'admin' ? (
              <div className="mt-2 flex items-center justify-between text-[11.5px] bg-[#F3F5F9] rounded-xl px-3 py-2">
                <span className="text-slate-600">Current Pending Balance</span>
                <span className="font-mono font-bold tabular-nums text-[#154090]">
                  {formatINR(selectedCustomer.outstandingDue)}
                </span>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                Amount (₹)
              </label>
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="15000"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono tabular-nums text-[15px] font-bold text-[#0B1B36] outline-none focus:border-[#154090]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                Bill / Ref No.
              </label>
              <input
                type="text"
                maxLength={40}
                value={refNo}
                onChange={(e) => setRefNo(e.target.value)}
                placeholder="SNF-2026-0001"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-[12.5px] outline-none focus:border-[#154090]"
              />
            </div>
          </div>

          {exceedsDue && role === 'admin' ? (
            <p className="text-[11.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              Entered amount exceeds current pending balance ({formatINR(selectedCustomer!.outstandingDue)}). Pending balance will settle to ₹0.
            </p>
          ) : null}

          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
              Payment Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['Cash', 'UPI', 'Bank Transfer'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`h-10 rounded-xl text-[12px] font-semibold border transition-colors ${
                    mode === m
                      ? 'bg-[#154090] text-white border-[#154090]'
                      : 'bg-white text-slate-600 border-slate-300'
                  }`}
                >
                  {m === 'Bank Transfer' ? 'Bank' : m}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving || !activePartyId}
            className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>{saving ? 'Saving...' : 'Record Payment'}</span>
          </button>

          <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>Saved payment entries are protected from silent deletion.</span>
          </p>
        </form>

        <section className="space-y-2.5">
          <SectionTitle title="Recent Entries" />
          <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100">
            {payments.length === 0 ? (
              <p className="px-4 py-8 text-center text-[12px] text-slate-500">
                No payment records saved yet.
              </p>
            ) : (
              payments.map((p) => (
                <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#0B1B36] truncate">{p.partyName}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.partyType} · {p.mode} · {p.invoiceRef}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-[13.5px] font-bold font-mono tabular-nums ${
                        p.partyType === 'Customer' ? 'text-emerald-700' : 'text-[#0B1B36]'
                      }`}
                    >
                      {p.partyType === 'Customer' ? '+' : '-'}
                      {formatINR(p.amount)}
                    </p>
                    <p className="text-[10.5px] text-slate-400">{p.date}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
