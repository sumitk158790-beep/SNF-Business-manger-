import type {
  CompanySettings,
  InvoiceRecord,
  NotificationEventType,
  NotificationSettings,
  NotificationStatus,
} from '../types/snf';

export const NOTIFICATION_EVENTS: {
  id: NotificationEventType;
  label: string;
  description: string;
  channels: ('whatsapp' | 'sms')[];
}[] = [
  {
    id: 'invoice_share',
    label: 'Invoice Share',
    description: 'Send invoice summary with total, paid, and pending balance.',
    channels: ['whatsapp'],
  },
  {
    id: 'order_confirmation',
    label: 'Order Confirmation',
    description: 'Confirm a new customer bill/order right after saving.',
    channels: ['whatsapp', 'sms'],
  },
  {
    id: 'order_status',
    label: 'Order Status Update',
    description: 'Notify packing, dispatch, or delivery progress.',
    channels: ['whatsapp', 'sms'],
  },
  {
    id: 'payment_reminder',
    label: 'Payment Reminder',
    description: 'Remind buyers of an open invoice pending balance.',
    channels: ['whatsapp'],
  },
  {
    id: 'payment_confirmation',
    label: 'Payment Confirmation',
    description: 'Confirm cash, UPI, or bank transfer receipt.',
    channels: ['sms', 'whatsapp'],
  },
];

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  whatsappEnabled: true,
  smsEnabled: false,
  events: {
    invoice_share: true,
    order_confirmation: true,
    order_status: true,
    payment_reminder: true,
    payment_confirmation: true,
  },
  templates: {
    invoice_share:
      '{{companyName}} ({{brandName}})\nInvoice: {{invoiceNo}}\nDate: {{date}}\nCustomer: {{customerName}}\nTotal: {{totalAmount}}\nPaid: {{paidAmount}}\nPending: {{pendingBalance}}\nThank you for your business.',
    order_confirmation:
      '{{companyName}} ({{brandName}}): Order {{invoiceNo}} confirmed for {{customerName}}. Total {{totalAmount}}, Paid {{paidAmount}}, Pending {{pendingBalance}}. Date: {{date}}.',
    order_status:
      '{{companyName}} ({{brandName}}): Update for {{invoiceNo}} — Status is now {{status}}. Contact us for dispatch details.',
    payment_reminder:
      'Gentle reminder from {{companyName}} ({{brandName}}). Invoice {{invoiceNo}} dated {{date}} has a pending balance of {{pendingBalance}}. Kindly arrange payment at your convenience.',
    payment_confirmation:
      '{{companyName}} ({{brandName}}): Received {{paidAmount}} via {{paymentMode}} for {{invoiceNo}}. Thank you, {{customerName}}.',
  },
};

export interface TemplateContext {
  companyName?: string;
  brandName?: string;
  customerName?: string;
  invoiceNo?: string;
  date?: string;
  totalAmount?: string;
  paidAmount?: string;
  pendingBalance?: string;
  status?: string;
  paymentMode?: string;
}

export function renderNotificationTemplate(
  template: string,
  context: TemplateContext
): string {
  const safeMap: Record<string, string> = {
    companyName: context.companyName || 'SUGA NATIONAL FISH',
    brandName: context.brandName || 'SNF',
    customerName: context.customerName || 'Customer',
    invoiceNo: context.invoiceNo || '-',
    date: context.date || '-',
    totalAmount: context.totalAmount || 'INR 0',
    paidAmount: context.paidAmount || 'INR 0',
    pendingBalance: context.pendingBalance || 'INR 0',
    status: context.status || 'Confirmed',
    paymentMode: context.paymentMode || 'Cash',
  };

  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) =>
    Object.prototype.hasOwnProperty.call(safeMap, key) ? safeMap[key] : ''
  );
}

export function buildTemplateContextFromInvoice(
  invoice: InvoiceRecord,
  company: CompanySettings,
  statusOverride?: string
): TemplateContext {
  const total = Math.round(invoice.items.reduce((sum, item) => sum + item.qty * item.rate, 0) * 100) / 100;
  const paid = Math.max(0, Math.min(invoice.paidAmount, total));
  const pending = Math.max(0, Math.round((total - paid) * 100) / 100);
  const fmt = (n: number) => `INR ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

  return {
    companyName: company.companyName || 'SUGA NATIONAL FISH',
    brandName: company.brandName || 'SNF',
    customerName: invoice.customerName,
    invoiceNo: invoice.invoiceNo,
    date: invoice.date,
    totalAmount: fmt(total),
    paidAmount: fmt(paid),
    pendingBalance: fmt(pending),
    status: statusOverride || invoice.paymentStatus,
    paymentMode: invoice.paymentMode,
  };
}

/**
 * Normalizes a phone number to E.164 (defaults 10-digit numbers to +91 for India).
 * Returns null if the number is not a valid international mobile format.
 */
export function normalizePhoneE164(raw: string): string | null {
  const stripped = raw.replace(/[\s\-()]/g, '');
  if (!stripped) return null;
  let candidate = stripped;
  if (/^\d{10}$/.test(stripped)) {
    candidate = `+91${stripped}`;
  } else if (/^91\d{10}$/.test(stripped)) {
    candidate = `+${stripped}`;
  } else if (!stripped.startsWith('+') && /^\d{11,15}$/.test(stripped)) {
    candidate = `+${stripped}`;
  }
  return /^\+[1-9]\d{7,14}$/.test(candidate) ? candidate : null;
}

/**
 * Builds an official manual WhatsApp share link (wa.me). Users review and tap Send themselves.
 */
export function buildManualWhatsAppUrl(rawPhone: string, message: string): string | null {
  const e164 = normalizePhoneE164(rawPhone);
  if (!e164) return null;
  const digits = e164.slice(1);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function getStatusLabel(status: NotificationStatus): {
  label: string;
  tone: 'emerald' | 'blue' | 'amber' | 'rose';
} {
  switch (status) {
    case 'accepted_by_provider':
      return { label: 'Accepted by Provider', tone: 'emerald' };
    case 'manual_shared':
      return { label: 'Manual WhatsApp Share', tone: 'blue' };
    case 'not_configured':
      return { label: 'Provider Not Configured', tone: 'amber' };
    case 'blocked_no_consent':
      return { label: 'Blocked (No Consent)', tone: 'amber' };
    case 'failed':
    default:
      return { label: 'Failed', tone: 'rose' };
  }
}
