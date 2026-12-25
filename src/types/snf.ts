export type UserRole = 'admin' | 'employee';

export type StockUnit = 'KG' | 'BOX';

export type ScreenId =
  | 'splash'
  | 'login'
  | 'otp'
  | 'admin_dashboard'
  | 'employee_dashboard'
  | 'customers'
  | 'suppliers'
  | 'stock'
  | 'purchase_entry'
  | 'create_bill'
  | 'invoice_preview'
  | 'payment_entry'
  | 'expenses'
  | 'reports'
  | 'profile'
  | 'company_settings'
  | 'notifications';

export interface ScreenMeta {
  id: ScreenId;
  index: number;
  title: string;
  shortTitle: string;
  group: 'Onboarding & Auth' | 'Dashboards' | 'Masters & Stock' | 'Billing & Finance' | 'Account';
  access: 'Public' | 'Admin & Employee' | 'Admin Only' | 'Employee View';
  description: string;
  hasBottomNav?: boolean;
  darkStatusBar?: boolean;
  relatedScreens?: ScreenId[];
}

export interface CustomerRecord {
  id: string;
  name: string;
  shopName?: string;
  businessType: string;
  phone: string;
  address?: string;
  marketArea: string;
  totalPurchase: number;
  totalPaid: number;
  outstandingDue: number;
  lastBillDate: string;
  creditLimit: number;
  status: 'Clear' | 'Due' | 'Overdue';
  whatsappConsent?: boolean;
  smsConsent?: boolean;
  consentUpdatedAt?: string;
}

export interface SupplierRecord {
  id: string;
  name: string;
  harbor: string;
  phone: string;
  primaryCatch: string;
  payableBalance: number;
  lastDelivery: string;
  preferredUnit: StockUnit;
}

export interface FishStockItem {
  id: string;
  species: string;
  grade: string;
  quantity: number;
  purchasedQty: number;
  soldQty: number;
  unit: StockUnit;
  kgPerBox: number;
  ratePerUnit: number;
  coldZone: string;
  freshness: 'Fresh Arrival' | 'Available' | 'Low Stock';
  updatedAt: string;
}

export interface BillLineItem {
  id: string;
  stockId: string;
  species: string;
  qty: number;
  unit: StockUnit;
  rate: number;
}

export const EXPENSE_CATEGORIES = [
  'Transport',
  'Labour',
  'Ice',
  'Electricity',
  'Packing',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface InvoiceRecord {
  invoiceNo: string;
  customerId?: string;
  date: string;
  dateIso?: string;
  createdAtMs?: number;
  time: string;
  customerName: string;
  customerPhone: string;
  customerArea: string;
  createdBy: string;
  createdByUid?: string;
  paymentStatus: 'Paid' | 'Partial' | 'Credit';
  paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Credit';
  items: BillLineItem[];
  paidAmount: number;
  notes?: string;
}

export interface PaymentRecord {
  id: string;
  customerId?: string;
  partyName: string;
  partyType: 'Customer' | 'Supplier';
  invoiceRef: string;
  amount: number;
  mode: 'Cash' | 'UPI' | 'Bank Transfer';
  date: string;
  dateIso?: string;
  createdAtMs?: number;
  recordedBy: string;
  recordedByUid?: string;
}

export interface ExpenseRecord {
  id: string;
  title: string;
  description?: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  expenseDate?: string;
  createdAtMs?: number;
  paidTo: string;
  mode: 'Cash' | 'UPI' | 'Bank Transfer';
  updatedAt?: string;
}

export interface PurchaseRecord {
  id: string;
  supplierId: string;
  supplierName: string;
  stockId?: string;
  species?: string;
  quantity?: number;
  unit?: StockUnit;
  ratePerUnit?: number;
  purchaseRef: string;
  arrivalDate: string;
  dateIso?: string;
  createdAtMs?: number;
  itemCount: number;
  totalAmount: number;
  createdByUid?: string;
}

export interface AuditLogRecord {
  id: string;
  action:
    | 'expense_created'
    | 'expense_updated'
    | 'bill_created'
    | 'payment_recorded'
    | 'purchase_recorded'
    | 'stock_config_updated'
    | 'company_settings_updated'
    | 'notification_settings_updated';
  entityType: 'expense' | 'bill' | 'payment' | 'purchase' | 'stock' | 'company_settings' | 'notification_settings';
  entityId: string;
  summary: string;
  previousValue?: string;
  newValue?: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  date: string;
  createdAtMs?: number;
}

export interface EmployeeRecord {
  uid: string;
  displayName: string;
  phoneNumber: string;
  active: boolean;
  assignedByUid: string;
  createdAt: string;
}

export interface CompanySettings {
  companyName: string;
  brandName: string;
  phone: string;
  address: string;
  email?: string;
  gstNumber?: string;
  footerNote?: string;
  logoDataUrl?: string;
  updatedAt?: string;
  updatedByUid?: string;
}

export type NotificationChannel = 'whatsapp' | 'sms';

export type NotificationEventType =
  | 'invoice_share'
  | 'order_confirmation'
  | 'order_status'
  | 'payment_reminder'
  | 'payment_confirmation';

export type NotificationStatus =
  | 'accepted_by_provider'
  | 'manual_shared'
  | 'not_configured'
  | 'failed'
  | 'blocked_no_consent';

export interface NotificationSettings {
  whatsappEnabled: boolean;
  smsEnabled: boolean;
  events: Record<NotificationEventType, boolean>;
  templates: Record<NotificationEventType, string>;
  updatedAt?: string;
  updatedByUid?: string;
}

export interface NotificationLogRecord {
  id: string;
  channel: NotificationChannel;
  eventType: NotificationEventType;
  customerId?: string;
  customerName: string;
  recipientPhone: string;
  invoiceRef?: string;
  messagePreview: string;
  status: NotificationStatus;
  provider?: string;
  providerMessageId?: string;
  errorReason?: string;
  consentVerified: boolean;
  sentByUid: string;
  sentByName: string;
  date: string;
  createdAtMs?: number;
}

export interface PurchaseLineDraft {
  id: string;
  stockId: string;
  species: string;
  qty: string;
  unit: StockUnit;
  rate: string;
}
