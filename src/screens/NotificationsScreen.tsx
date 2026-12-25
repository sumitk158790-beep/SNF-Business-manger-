import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  History,
  Loader2,
  MessageCircle,
  MessageSquare,
  Save,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type {
  CompanySettings,
  CustomerRecord,
  InvoiceRecord,
  NotificationChannel,
  NotificationEventType,
  NotificationLogRecord,
  NotificationSettings,
} from '../types/snf';
import {
  buildManualWhatsAppUrl,
  buildTemplateContextFromInvoice,
  getStatusLabel,
  NOTIFICATION_EVENTS,
  renderNotificationTemplate,
} from '../lib/notificationTemplates';
import {
  fetchProviderStatus,
  sendViaProvider,
  type NotificationProviderStatus,
} from '../lib/notificationsClient';
import { MobileAppBar, SectionTitle } from '../components/common/PhoneUI';

type CenterTab = 'send' | 'settings' | 'history';

export function NotificationsScreen({
  settings,
  companySettings,
  customers,
  invoices,
  logs,
  staffName,
  onSaveSettings,
  onLogNotification,
  onUpdateCustomerConsent,
  onBack,
  onShowToast,
}: {
  settings: NotificationSettings;
  companySettings: CompanySettings;
  customers: CustomerRecord[];
  invoices: InvoiceRecord[];
  logs: NotificationLogRecord[];
  staffName: string;
  onSaveSettings: (next: NotificationSettings) => Promise<void>;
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
  onUpdateCustomerConsent: (
    customerId: string,
    consent: { whatsappConsent: boolean; smsConsent: boolean }
  ) => Promise<void>;
  onBack: () => void;
  onShowToast: (msg: string) => void;
}) {
  const [tab, setTab] = useState<CenterTab>('send');
  const [providerStatus, setProviderStatus] = useState<NotificationProviderStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Send composer state
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [eventType, setEventType] = useState<NotificationEventType>('invoice_share');
  const [channel, setChannel] = useState<NotificationChannel>('whatsapp');
  const [orderStatusText, setOrderStatusText] = useState('Dispatched');
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  // Editable settings state
  const [draft, setDraft] = useState<NotificationSettings>(() => ({
    ...settings,
    events: { ...settings.events },
    templates: { ...settings.templates },
  }));
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setDraft({
      ...settings,
      events: { ...settings.events },
      templates: { ...settings.templates },
    });
  }, [settings]);

  useEffect(() => {
    let active = true;
    void fetchProviderStatus().then((res) => {
      if (active) {
        setProviderStatus(res);
        setLoadingStatus(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedCustomer = customers.find((c) => c.id === customerId) ?? customers[0];
  const customerInvoices = useMemo(
    () =>
      selectedCustomer
        ? invoices.filter(
            (i) =>
              (i.customerId && i.customerId === selectedCustomer.id) ||
              i.customerName === selectedCustomer.name
          )
        : [],
    [invoices, selectedCustomer]
  );
  const selectedInvoice =
    customerInvoices.find((i) => i.invoiceNo === invoiceNo) ?? customerInvoices[0] ?? null;

  const hasConsent = selectedCustomer
    ? channel === 'whatsapp'
      ? Boolean(selectedCustomer.whatsappConsent)
      : Boolean(selectedCustomer.smsConsent)
    : false;

  const messageText = useMemo(() => {
    const template = settings.templates[eventType] || '';
    if (selectedInvoice) {
      return renderNotificationTemplate(
        template,
        buildTemplateContextFromInvoice(
          selectedInvoice,
          companySettings,
          eventType === 'order_status' ? orderStatusText : undefined
        )
      );
    }
    const fmtDue = `INR ${(selectedCustomer?.outstandingDue ?? 0).toLocaleString('en-IN', {
      maximumFractionDigits: 2,
    })}`;
    return renderNotificationTemplate(template, {
      companyName: companySettings.companyName || 'SUGA NATIONAL FISH',
      brandName: companySettings.brandName || 'SNF',
      customerName: selectedCustomer?.name || 'Customer',
      invoiceNo: 'ACCOUNT',
      date: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      totalAmount: `INR ${(selectedCustomer?.totalPurchase ?? 0).toLocaleString('en-IN')}`,
      paidAmount: `INR ${(selectedCustomer?.totalPaid ?? 0).toLocaleString('en-IN')}`,
      pendingBalance: fmtDue,
      status: orderStatusText,
      paymentMode: 'UPI',
    });
  }, [settings.templates, eventType, selectedInvoice, companySettings, selectedCustomer, orderStatusText]);

  const manualWaUrl =
    selectedCustomer && channel === 'whatsapp'
      ? buildManualWhatsAppUrl(selectedCustomer.phone, messageText)
      : null;

  const channelEnabled = channel === 'whatsapp' ? settings.whatsappEnabled : settings.smsEnabled;
  const eventEnabled = Boolean(settings.events[eventType]);
  const channelConfigured =
    channel === 'whatsapp'
      ? Boolean(providerStatus?.whatsappConfigured)
      : Boolean(providerStatus?.smsConfigured);

  const handleAutomatedSend = async () => {
    if (!selectedCustomer) {
      onShowToast('Add a customer first.');
      return;
    }
    if (!channelEnabled || !eventEnabled) {
      onShowToast('Enable this channel and event in Controls & Templates first.');
      return;
    }
    if (!hasConsent) {
      await onLogNotification({
        channel,
        eventType,
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        recipientPhone: selectedCustomer.phone,
        invoiceRef: selectedInvoice?.invoiceNo,
        messagePreview: messageText,
        status: 'blocked_no_consent',
        errorReason: 'Customer opt-in consent missing.',
        consentVerified: false,
        sentByName: staffName,
      });
      onShowToast('Blocked: obtain customer consent before sending automated messages.');
      return;
    }

    setSending(true);
    try {
      const result = await sendViaProvider({
        channel,
        eventType,
        recipientPhone: selectedCustomer.phone,
        message: messageText,
        consentConfirmed: true,
      });

      await onLogNotification({
        channel,
        eventType,
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        recipientPhone: selectedCustomer.phone,
        invoiceRef: selectedInvoice?.invoiceNo,
        messagePreview: messageText,
        status: result.status,
        provider: result.provider,
        providerMessageId: result.providerMessageId,
        errorReason: result.error,
        consentVerified: true,
        sentByName: staffName,
      });

      if (result.ok) {
        onShowToast(
          `Accepted by ${result.provider || 'provider'} (ID: ${result.providerMessageId || 'confirmed'}).`
        );
      } else {
        onShowToast(result.error || 'Message was not sent by provider.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleManualShareClick = async () => {
    if (!selectedCustomer) return;
    await onLogNotification({
      channel: 'whatsapp',
      eventType,
      customerId: selectedCustomer.id,
      customerName: selectedCustomer.name,
      recipientPhone: selectedCustomer.phone,
      invoiceRef: selectedInvoice?.invoiceNo,
      messagePreview: messageText,
      status: 'manual_shared',
      provider: 'Manual WhatsApp Share (wa.me)',
      consentVerified: hasConsent,
      sentByName: staffName,
    });
    onShowToast('Manual WhatsApp share opened & logged. Tap Send inside WhatsApp.');
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      onShowToast('Message text copied.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onShowToast('Copy message manually.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSaveSettings(draft);
      onShowToast('Notification settings & templates saved to Firestore.');
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const toneClass = (tone: 'emerald' | 'blue' | 'amber' | 'rose') => {
    if (tone === 'emerald') return 'bg-emerald-50 text-emerald-700';
    if (tone === 'blue') return 'bg-[#EEF3FB] text-[#154090]';
    if (tone === 'amber') return 'bg-amber-50 text-amber-800';
    return 'bg-rose-50 text-rose-700';
  };

  return (
    <div className="h-full flex flex-col bg-[#F3F5F9]">
      <MobileAppBar
        title="WhatsApp & SMS"
        subtitle="Admin Controls · Templates & History"
        tone="navy"
        onBack={onBack}
      />

      <div className="shrink-0 bg-[#0B1B36] px-4 pb-3 pt-1">
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#11274B] rounded-xl">
          {([
            { id: 'send', label: 'Send & Share' },
            { id: 'settings', label: 'Templates' },
            { id: 'history', label: `History (${logs.length})` },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-8 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                tab === t.id ? 'bg-[#D8B45B] text-[#061021]' : 'text-slate-200 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto phone-scroll px-4 py-4 space-y-4">
        {/* Provider Connection Status Banner (boolean status only — zero secret values or inputs) */}
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 space-y-2">
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-[#0B1B36] flex items-center gap-1.5">
              <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
              <span>WhatsApp Business API</span>
            </span>
            <span
              className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md ${
                loadingStatus
                  ? 'bg-slate-100 text-slate-500'
                  : providerStatus?.whatsappConfigured
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {loadingStatus
                ? 'Checking...'
                : providerStatus?.whatsappConfigured
                ? 'Configured'
                : 'Manual Share Only'}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11.5px]">
            <span className="font-semibold text-[#0B1B36] flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-[#154090]" />
              <span>Twilio SMS API</span>
            </span>
            <span
              className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md ${
                loadingStatus
                  ? 'bg-slate-100 text-slate-500'
                  : providerStatus?.smsConfigured
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {loadingStatus
                ? 'Checking...'
                : providerStatus?.smsConfigured
                ? 'Configured'
                : 'Not Configured'}
            </span>
          </div>
          <p className="text-[10.5px] text-slate-500 leading-snug pt-0.5">
            API credentials are kept strictly on the server via environment variables — never stored inside the client app.
          </p>
        </div>

        {tab === 'send' ? (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3.5">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {(['whatsapp', 'sms'] as NotificationChannel[]).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setChannel(ch)}
                    className={`h-9 rounded-lg text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      channel === ch ? 'bg-[#0B1B36] text-[#EAD08B]' : 'text-slate-600'
                    }`}
                  >
                    {ch === 'whatsapp' ? (
                      <MessageCircle className="w-3.5 h-3.5" />
                    ) : (
                      <MessageSquare className="w-3.5 h-3.5" />
                    )}
                    <span>{ch === 'whatsapp' ? 'WhatsApp' : 'SMS'}</span>
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                  Customer
                </label>
                <select
                  value={selectedCustomer?.id ?? ''}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    setInvoiceNo('');
                  }}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-[13px] font-medium text-[#0B1B36] outline-none"
                >
                  {customers.length === 0 ? (
                    <option value="">No customers yet</option>
                  ) : (
                    customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.phone}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                    Notification Type
                  </label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as NotificationEventType)}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-[12px] text-[#0B1B36] outline-none"
                  >
                    {NOTIFICATION_EVENTS.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                    Invoice (Optional)
                  </label>
                  <select
                    value={selectedInvoice?.invoiceNo ?? ''}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-[12px] font-mono text-[#0B1B36] outline-none"
                  >
                    {customerInvoices.length === 0 ? (
                      <option value="">Account Summary</option>
                    ) : (
                      customerInvoices.map((i) => (
                        <option key={i.invoiceNo} value={i.invoiceNo}>
                          {i.invoiceNo}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              {eventType === 'order_status' ? (
                <div>
                  <label className="block text-[11.5px] font-semibold text-slate-700 mb-1">
                    Order Status
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {['Confirmed', 'Packed', 'Dispatched', 'Delivered'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderStatusText(st)}
                        className={`h-8 rounded-lg text-[10.5px] font-semibold border ${
                          orderStatusText === st
                            ? 'bg-[#154090] text-white border-[#154090]'
                            : 'bg-white text-slate-600 border-slate-200'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Consent Verification Row */}
              {selectedCustomer ? (
                <div
                  className={`rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 text-[11.5px] border ${
                    hasConsent
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} consent:{' '}
                      <strong>{hasConsent ? 'Opted In' : 'Not Recorded'}</strong>
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateCustomerConsent(selectedCustomer.id, {
                        whatsappConsent:
                          channel === 'whatsapp'
                            ? !selectedCustomer.whatsappConsent
                            : Boolean(selectedCustomer.whatsappConsent),
                        smsConsent:
                          channel === 'sms'
                            ? !selectedCustomer.smsConsent
                            : Boolean(selectedCustomer.smsConsent),
                      })
                    }
                    className="text-[11px] font-bold underline shrink-0"
                  >
                    {hasConsent ? 'Revoke' : 'Record Opt-In'}
                  </button>
                </div>
              ) : null}

              {/* Preview Box */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600">Message Preview</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyMessage()}
                    className="text-[11px] font-semibold text-[#154090] flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed bg-[#F3F5F9] border border-slate-200 rounded-xl p-3 text-[#0B1B36]">
                  {messageText}
                </pre>
              </div>

              {!channelConfigured ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {channel === 'whatsapp'
                      ? 'WhatsApp Business API is not configured. Use the manual WhatsApp share link below to review and send yourself.'
                      : 'Twilio SMS credentials are not configured on the server. Automated SMS cannot be delivered yet.'}
                  </span>
                </div>
              ) : null}

              <div className="space-y-2">
                {channel === 'whatsapp' && manualWaUrl ? (
                  <a
                    href={manualWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void handleManualShareClick()}
                    className="w-full h-11 rounded-xl bg-emerald-700 text-white text-[13px] font-semibold flex items-center justify-center gap-2 hover:bg-emerald-800 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Open WhatsApp Share (Manual)</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>
                ) : null}

                <button
                  type="button"
                  disabled={sending || !selectedCustomer || !channelEnabled || !eventEnabled}
                  onClick={() => void handleAutomatedSend()}
                  className="w-full h-11 rounded-xl bg-[#0B1B36] text-[#EAD08B] text-[13px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>
                    {sending
                      ? 'Sending via Provider...'
                      : channel === 'whatsapp'
                      ? 'Send via WhatsApp Business API'
                      : 'Send via SMS Provider'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'settings' ? (
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3">
              <SectionTitle title="Channel Switches" />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold text-[#0B1B36]">WhatsApp Notifications</p>
                  <p className="text-[11px] text-slate-500">Allow invoice sharing & WhatsApp alerts</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.whatsappEnabled}
                  onClick={() => setDraft((d) => ({ ...d, whatsappEnabled: !d.whatsappEnabled }))}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    draft.whatsappEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      draft.whatsappEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div>
                  <p className="text-[13px] font-semibold text-[#0B1B36]">SMS Notifications</p>
                  <p className="text-[11px] text-slate-500">Order confirmation, payment & status SMS</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.smsEnabled}
                  onClick={() => setDraft((d) => ({ ...d, smsEnabled: !d.smsEnabled }))}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    draft.smsEnabled ? 'bg-[#154090]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      draft.smsEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-3">
              <SectionTitle title="Events & Message Templates" />
              <p className="text-[10.5px] text-slate-500 leading-relaxed">
                Variables: <code className="font-mono">{'{{companyName}}'}</code>,{' '}
                <code className="font-mono">{'{{brandName}}'}</code>,{' '}
                <code className="font-mono">{'{{customerName}}'}</code>,{' '}
                <code className="font-mono">{'{{invoiceNo}}'}</code>,{' '}
                <code className="font-mono">{'{{date}}'}</code>,{' '}
                <code className="font-mono">{'{{totalAmount}}'}</code>,{' '}
                <code className="font-mono">{'{{paidAmount}}'}</code>,{' '}
                <code className="font-mono">{'{{pendingBalance}}'}</code>,{' '}
                <code className="font-mono">{'{{status}}'}</code>,{' '}
                <code className="font-mono">{'{{paymentMode}}'}</code>
              </p>

              <div className="divide-y divide-slate-100">
                {NOTIFICATION_EVENTS.map((ev) => (
                  <div key={ev.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-bold text-[#0B1B36]">{ev.label}</p>
                        <p className="text-[10.5px] text-slate-500">{ev.description}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={draft.events[ev.id]}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            events: { ...d.events, [ev.id]: !d.events[ev.id] },
                          }))
                        }
                        className={`w-10 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                          draft.events[ev.id] ? 'bg-[#154090]' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`block w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            draft.events[ev.id] ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={800}
                      value={draft.templates[ev.id]}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          templates: { ...d.templates, [ev.id]: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-[11.5px] leading-snug outline-none focus:border-[#154090] resize-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[13.5px] flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {savingSettings ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{savingSettings ? 'Saving...' : 'Save Notification Settings'}</span>
            </button>
          </form>
        ) : null}

        {tab === 'history' ? (
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2.5">
            <div className="flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#154090]" />
              <SectionTitle title={`Notification History (${logs.length})`} />
            </div>
            {logs.length === 0 ? (
              <p className="text-[12px] text-slate-500 py-6 text-center">
                No WhatsApp or SMS notifications recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {logs.map((entry) => {
                  const badge = getStatusLabel(entry.status);
                  return (
                    <div key={entry.id} className="py-3 space-y-1 text-[11.5px]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#0B1B36] truncate">
                            {entry.customerName}{' '}
                            {entry.invoiceRef ? (
                              <span className="font-mono font-normal text-slate-500">
                                · {entry.invoiceRef}
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[10.5px] font-mono text-slate-500">
                            {entry.channel.toUpperCase()} · {entry.recipientPhone}
                          </p>
                        </div>
                        <span
                          className={`text-[9.5px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${toneClass(
                            badge.tone
                          )}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-2">{entry.messagePreview}</p>
                      {entry.providerMessageId ? (
                        <p className="text-[10px] font-mono text-emerald-700">
                          Provider ID: {entry.providerMessageId}
                        </p>
                      ) : null}
                      {entry.errorReason ? (
                        <p className="text-[10px] text-amber-800">{entry.errorReason}</p>
                      ) : null}
                      <p className="text-[10px] text-slate-400">
                        {entry.sentByName} · {entry.date} · Consent:{' '}
                        {entry.consentVerified ? 'Yes' : 'No'}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
