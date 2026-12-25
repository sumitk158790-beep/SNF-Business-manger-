import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import type {
  AuditLogRecord,
  BillLineItem,
  CompanySettings,
  CustomerRecord,
  EmployeeRecord,
  ExpenseCategory,
  ExpenseRecord,
  FishStockItem,
  InvoiceRecord,
  NotificationChannel,
  NotificationEventType,
  NotificationLogRecord,
  NotificationSettings,
  NotificationStatus,
  PaymentRecord,
  PurchaseRecord,
  StockUnit,
  SupplierRecord,
  UserRole,
} from '../types/snf';
import { getLocalIsoDate, normalizeExpenseCategory } from './financeMath';
import { DEFAULT_NOTIFICATION_SETTINGS } from './notificationTemplates';

function formatTs(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return 'Just now';
}

function formatTsIso(value: unknown): string | undefined {
  if (value instanceof Timestamp) {
    return getLocalIsoDate(value.toDate());
  }
  return undefined;
}

function formatTsMs(value: unknown): number | undefined {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  return undefined;
}

function formatTsTime(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

function makeAuditPayload(params: {
  action: AuditLogRecord['action'];
  entityType: AuditLogRecord['entityType'];
  entityId: string;
  summary: string;
  previousValue?: string;
  newValue?: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
}) {
  return {
    action: params.action,
    entityType: params.entityType,
    entityId: sanitizeId(params.entityId),
    summary: params.summary.trim().slice(0, 240),
    ...(params.previousValue ? { previousValue: params.previousValue.trim().slice(0, 240) } : {}),
    ...(params.newValue ? { newValue: params.newValue.trim().slice(0, 240) } : {}),
    actorUid: params.actorUid,
    actorName: (params.actorName || 'Staff').trim().slice(0, 80),
    actorRole: params.actorRole,
    createdAt: serverTimestamp(),
  };
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `ID-${Date.now()}`;
}

export function assertValidUnit(unit: string): StockUnit {
  return unit === 'BOX' ? 'BOX' : 'KG';
}

function makeDocId(prefix: string): string {
  return sanitizeId(`${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
}

function roundQty(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Safely converts a quantity between KG and BOX using configurable kgPerBox.
 */
export function convertStockQty(
  qty: number,
  fromUnit: StockUnit,
  toUnit: StockUnit,
  kgPerBox: number
): number {
  const safeRatio = kgPerBox > 0 ? kgPerBox : 10;
  if (fromUnit === toUnit) return roundQty(qty);
  if (fromUnit === 'BOX' && toUnit === 'KG') return roundQty(qty * safeRatio);
  return roundQty(qty / safeRatio);
}

function computeFreshness(qty: number, unit: StockUnit): FishStockItem['freshness'] {
  const lowThreshold = unit === 'BOX' ? 5 : 25;
  if (qty <= lowThreshold) return 'Low Stock';
  return 'Available';
}

// Role Lookup (Trusted DB markers only)
export async function resolveUserRole(uid: string): Promise<'admin' | 'employee' | 'pending'> {
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) return 'admin';
  } catch (error) {
    console.warn('Admin check returned error:', error);
  }

  try {
    const empSnap = await getDoc(doc(db, 'employees', uid));
    if (empSnap.exists() && empSnap.data()?.active === true) {
      return 'employee';
    }
  } catch (error) {
    console.warn('Employee check returned error:', error);
  }

  return 'pending';
}

export async function ensureUserProfile(
  uid: string,
  phoneNumber: string | null,
  defaultName: string
): Promise<{ displayName: string; defaultUnit: StockUnit; compactReceipts: boolean }> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        displayName: String(d.displayName || defaultName),
        defaultUnit: assertValidUnit(String(d.defaultUnit || 'KG')),
        compactReceipts: Boolean(d.compactReceipts),
      };
    }
    const payload = {
      uid,
      displayName: defaultName.slice(0, 80),
      phoneNumber: (phoneNumber || '').slice(0, 20),
      defaultUnit: 'KG' as StockUnit,
      compactReceipts: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      displayName: payload.displayName,
      defaultUnit: 'KG',
      compactReceipts: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPreferences(
  uid: string,
  prefs: { displayName: string; phoneNumber: string; defaultUnit: StockUnit; compactReceipts: boolean }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: prefs.displayName.trim().slice(0, 80),
      phoneNumber: prefs.phoneNumber.trim().slice(0, 20),
      defaultUnit: assertValidUnit(prefs.defaultUnit),
      compactReceipts: Boolean(prefs.compactReceipts),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Customers
export async function fetchCustomers(): Promise<CustomerRecord[]> {
  const path = 'customers';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: String(x.name || ''),
        shopName: x.shopName ? String(x.shopName) : '',
        businessType: String(x.businessType || 'Retail Counter'),
        phone: String(x.phone || ''),
        address: x.address ? String(x.address) : '',
        marketArea: String(x.marketArea || ''),
        totalPurchase: Number(x.totalPurchase || 0),
        totalPaid: Number(x.totalPaid || 0),
        outstandingDue: Number(x.outstandingDue || 0),
        creditLimit: Number(x.creditLimit || 0),
        lastBillDate: String(x.lastBillDate || formatTs(x.updatedAt)),
        status: (x.status === 'Overdue' || x.status === 'Due' ? x.status : 'Clear') as CustomerRecord['status'],
        whatsappConsent: Boolean(x.whatsappConsent),
        smsConsent: Boolean(x.smsConsent),
        consentUpdatedAt: x.consentUpdatedAt ? formatTs(x.consentUpdatedAt) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCustomer(input: {
  name: string;
  shopName?: string;
  businessType: string;
  phone: string;
  address?: string;
  marketArea: string;
  creditLimit?: number;
  whatsappConsent?: boolean;
  smsConsent?: boolean;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const id = makeDocId('CUS');
  const path = `customers/${id}`;
  const hasConsent = Boolean(input.whatsappConsent || input.smsConsent);
  try {
    await setDoc(doc(db, 'customers', id), {
      name: input.name.trim().slice(0, 100),
      shopName: (input.shopName || '').trim().slice(0, 100),
      businessType: input.businessType.trim().slice(0, 60),
      phone: input.phone.trim().slice(0, 20),
      address: (input.address || '').trim().slice(0, 180),
      marketArea: input.marketArea.trim().slice(0, 80),
      totalPurchase: 0,
      totalPaid: 0,
      outstandingDue: 0,
      creditLimit: Math.max(0, Number(input.creditLimit ?? 50000)),
      status: 'Clear',
      whatsappConsent: Boolean(input.whatsappConsent),
      smsConsent: Boolean(input.smsConsent),
      ...(hasConsent ? { consentUpdatedAt: serverTimestamp() } : {}),
      lastBillDate: 'No bills yet',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Suppliers (Admin only)
export async function fetchSuppliers(): Promise<SupplierRecord[]> {
  const path = 'suppliers';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        name: String(x.name || ''),
        harbor: String(x.harbor || ''),
        phone: String(x.phone || ''),
        primaryCatch: String(x.primaryCatch || 'Rohu, Catla, Mrigal'),
        payableBalance: Number(x.payableBalance || 0),
        lastDelivery: String(x.lastDelivery || formatTs(x.updatedAt)),
        preferredUnit: assertValidUnit(String(x.preferredUnit || 'KG')),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSupplier(input: {
  name: string;
  harbor: string;
  phone: string;
  primaryCatch?: string;
  preferredUnit: StockUnit;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const id = makeDocId('SUP');
  const path = `suppliers/${id}`;
  try {
    await setDoc(doc(db, 'suppliers', id), {
      name: input.name.trim().slice(0, 100),
      harbor: input.harbor.trim().slice(0, 80),
      phone: input.phone.trim().slice(0, 20),
      primaryCatch: (input.primaryCatch || 'Rohu, Catla, Mrigal').trim().slice(0, 120),
      payableBalance: 0,
      preferredUnit: assertValidUnit(input.preferredUnit),
      lastDelivery: 'Pending first entry',
      createdByUid: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Fish Stock (KG & BOX only, tracks purchased/sold/available + configurable kgPerBox)
export async function fetchFishStock(): Promise<FishStockItem[]> {
  const path = 'fishStock';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        species: String(x.species || ''),
        grade: String(x.grade || ''),
        quantity: roundQty(Number(x.quantity || 0)),
        purchasedQty: roundQty(Number(x.purchasedQty ?? x.quantity ?? 0)),
        soldQty: roundQty(Number(x.soldQty || 0)),
        unit: assertValidUnit(String(x.unit || 'KG')),
        kgPerBox: Number(x.kgPerBox || 10),
        ratePerUnit: Number(x.ratePerUnit || 0),
        coldZone: String(x.coldZone || 'Bay A1'),
        freshness: (
          x.freshness === 'Fresh Arrival' || x.freshness === 'Low Stock'
            ? x.freshness
            : 'Available'
        ) as FishStockItem['freshness'],
        updatedAt: formatTsTime(x.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFishStockItem(input: {
  species: string;
  grade: string;
  quantity: number;
  unit: StockUnit;
  kgPerBox: number;
  ratePerUnit: number;
  coldZone: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const id = makeDocId('STK');
  const path = `fishStock/${id}`;
  const qty = roundQty(Math.max(0, Number(input.quantity) || 0));
  const unit = assertValidUnit(input.unit);
  const kgPerBox = Math.min(200, Math.max(0.5, Number(input.kgPerBox) || 10));
  try {
    await setDoc(doc(db, 'fishStock', id), {
      species: input.species.trim().slice(0, 80),
      grade: input.grade.trim().slice(0, 80),
      quantity: qty,
      purchasedQty: qty,
      soldQty: 0,
      unit,
      kgPerBox,
      ratePerUnit: Math.max(0, Number(input.ratePerUnit) || 0),
      coldZone: input.coldZone.trim().slice(0, 40),
      freshness: qty <= (unit === 'BOX' ? 5 : 25) ? 'Low Stock' : 'Fresh Arrival',
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateFishStockConfig(
  stockId: string,
  patch: { kgPerBox: number; ratePerUnit: number },
  actorName = 'Admin'
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const cleanId = sanitizeId(stockId);
  const path = `fishStock/${cleanId}`;
  const safeKgPerBox = Math.min(200, Math.max(0.5, Number(patch.kgPerBox) || 10));
  const safeRate = Math.max(0, Number(patch.ratePerUnit) || 0);
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'fishStock', cleanId);
      const snap = await tx.get(ref);
      const prev = snap.exists() ? snap.data() : null;
      tx.update(ref, {
        kgPerBox: safeKgPerBox,
        ratePerUnit: safeRate,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
      tx.set(
        doc(db, 'auditLogs', makeDocId('AUD')),
        makeAuditPayload({
          action: 'stock_config_updated',
          entityType: 'stock',
          entityId: cleanId,
          summary: `Updated ${prev?.species || cleanId} KG/BOX & rate`,
          previousValue: prev ? `Ratio ${prev.kgPerBox} KG/BOX, Rate INR ${prev.ratePerUnit}` : undefined,
          newValue: `Ratio ${safeKgPerBox} KG/BOX, Rate INR ${safeRate}`,
          actorUid: uid,
          actorName,
          actorRole: 'admin',
        })
      );
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function initializeCoreFishTypes(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const defaults: { id: string; species: string; unit: StockUnit; kgPerBox: number; rate: number; zone: string }[] = [
    { id: 'STK-ROHU', species: 'Rohu', unit: 'KG', kgPerBox: 15, rate: 210, zone: 'Bay A1' },
    { id: 'STK-CATLA', species: 'Catla', unit: 'KG', kgPerBox: 15, rate: 230, zone: 'Bay A2' },
    { id: 'STK-MRIGAL', species: 'Mrigal', unit: 'BOX', kgPerBox: 20, rate: 3600, zone: 'Bay B1' },
  ];
  try {
    for (const d of defaults) {
      const ref = doc(db, 'fishStock', d.id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          species: d.species,
          grade: 'Standard Whole',
          quantity: 0,
          purchasedQty: 0,
          soldQty: 0,
          unit: d.unit,
          kgPerBox: d.kgPerBox,
          ratePerUnit: d.rate,
          coldZone: d.zone,
          freshness: 'Low Stock',
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'fishStock');
  }
}

export async function fetchPurchases(): Promise<PurchaseRecord[]> {
  const path = 'purchases';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        supplierId: String(x.supplierId || ''),
        supplierName: String(x.supplierName || ''),
        stockId: x.stockId ? String(x.stockId) : undefined,
        species: x.species ? String(x.species) : undefined,
        quantity: typeof x.quantity === 'number' ? x.quantity : undefined,
        unit: x.unit ? assertValidUnit(String(x.unit)) : undefined,
        ratePerUnit: typeof x.ratePerUnit === 'number' ? x.ratePerUnit : undefined,
        purchaseRef: String(x.purchaseRef || ''),
        arrivalDate: String(x.arrivalDate || formatTs(x.createdAt)),
        dateIso: formatTsIso(x.createdAt),
        createdAtMs: formatTsMs(x.createdAt),
        itemCount: Number(x.itemCount || 1),
        totalAmount: Number(x.totalAmount || 0),
        createdByUid: x.createdByUid ? String(x.createdByUid) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// Atomic Transactional Purchase Entry — updates stock ONLY after valid purchase record
export async function recordPurchaseTransaction(input: {
  supplierId: string;
  supplierName: string;
  purchaseRef: string;
  arrivalDate: string;
  actorName?: string;
  lines: { stockId: string; species: string; qty: number; unit: StockUnit; rate: number }[];
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const validLines = input.lines.filter((l) => l.stockId && l.qty > 0 && l.rate >= 0);
  if (validLines.length === 0) {
    throw new Error('Add at least one valid stock lot with quantity greater than 0.');
  }
  const purchaseId = makeDocId('PUR');
  const totalAmount = validLines.reduce((sum, l) => sum + l.qty * l.rate, 0);
  if (totalAmount <= 0) {
    throw new Error('Purchase total must be greater than ₹0.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const supRef = doc(db, 'suppliers', sanitizeId(input.supplierId));
      const supSnap = await tx.get(supRef);
      if (!supSnap.exists()) {
        throw new Error('Selected supplier no longer exists.');
      }

      // Read all unique stock docs first (Firestore transaction rule: reads before writes)
      const uniqueIds = Array.from(new Set(validLines.map((l) => sanitizeId(l.stockId))));
      const stockMap = new Map<string, { ref: ReturnType<typeof doc>; data: Record<string, unknown> }>();
      for (const sid of uniqueIds) {
        const sRef = doc(db, 'fishStock', sid);
        const sSnap = await tx.get(sRef);
        if (!sSnap.exists()) {
          throw new Error(`Stock item "${sid}" was not found.`);
        }
        stockMap.set(sid, { ref: sRef, data: sSnap.data() as Record<string, unknown> });
      }

      // Aggregate stock deltas safely per stock doc
      const deltaMap = new Map<string, number>();
      const latestRateMap = new Map<string, number>();
      for (const line of validLines) {
        const sid = sanitizeId(line.stockId);
        const entry = stockMap.get(sid)!;
        const stockUnit = assertValidUnit(String(entry.data.unit || 'KG'));
        const kgPerBox = Number(entry.data.kgPerBox || 10);
        const addedInStockUnit = convertStockQty(line.qty, assertValidUnit(line.unit), stockUnit, kgPerBox);
        deltaMap.set(sid, roundQty((deltaMap.get(sid) || 0) + addedInStockUnit));
        latestRateMap.set(sid, line.rate);
      }

      // Apply stock updates
      for (const [sid, addedQty] of deltaMap.entries()) {
        const entry = stockMap.get(sid)!;
        const curQty = Number(entry.data.quantity || 0);
        const curPurchased = Number(entry.data.purchasedQty ?? curQty);
        const newQty = roundQty(curQty + addedQty);
        const newPurchased = roundQty(curPurchased + addedQty);
        const stockUnit = assertValidUnit(String(entry.data.unit || 'KG'));
        tx.update(entry.ref, {
          quantity: newQty,
          purchasedQty: newPurchased,
          ratePerUnit: latestRateMap.get(sid) ?? Number(entry.data.ratePerUnit || 0),
          freshness: newQty <= (stockUnit === 'BOX' ? 5 : 25) ? 'Low Stock' : 'Fresh Arrival',
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      }

      // Write immutable purchase record
      const first = validLines[0];
      tx.set(doc(db, 'purchases', purchaseId), {
        supplierId: sanitizeId(input.supplierId),
        supplierName: input.supplierName.trim().slice(0, 100),
        stockId: sanitizeId(first.stockId),
        species: first.species.trim().slice(0, 80),
        quantity: first.qty,
        unit: assertValidUnit(first.unit),
        ratePerUnit: first.rate,
        purchaseRef: input.purchaseRef.trim().slice(0, 40),
        arrivalDate: input.arrivalDate.trim().slice(0, 40),
        itemCount: validLines.length,
        totalAmount: Math.round(totalAmount * 100) / 100,
        createdByUid: uid,
        createdAt: serverTimestamp(),
      });

      tx.update(supRef, {
        lastDelivery: input.arrivalDate.trim().slice(0, 40),
        updatedAt: serverTimestamp(),
      });

      tx.set(
        doc(db, 'auditLogs', makeDocId('AUD')),
        makeAuditPayload({
          action: 'purchase_recorded',
          entityType: 'purchase',
          entityId: purchaseId,
          summary: `Purchase ${input.purchaseRef} from ${input.supplierName}`,
          newValue: `${first.qty} ${assertValidUnit(first.unit)} ${first.species} · INR ${Math.round(totalAmount * 100) / 100}`,
          actorUid: uid,
          actorName: input.actorName || 'Admin',
          actorRole: 'admin',
        })
      );
    });
    return purchaseId;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('not found') || error.message.includes('no longer exists'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `purchases/${purchaseId}`);
  }
}

// Bills & Items
export async function fetchBills(role: 'admin' | 'employee'): Promise<InvoiceRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'bills';
  try {
    const q =
      role === 'admin'
        ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(200))
        : query(collection(db, path), where('createdByUid', '==', uid), limit(100));
    const snap = await getDocs(q);
    const bills: InvoiceRecord[] = [];
    for (const d of snap.docs) {
      const x = d.data();
      const itemSnap = await getDocs(collection(db, 'bills', d.id, 'items'));
      const items: BillLineItem[] = itemSnap.docs.map((it) => {
        const ix = it.data();
        return {
          id: it.id,
          stockId: String(ix.stockId || ''),
          species: String(ix.species || ''),
          qty: Number(ix.qty || 0),
          unit: assertValidUnit(String(ix.unit || 'KG')),
          rate: Number(ix.rate || 0),
        };
      });
      bills.push({
        invoiceNo: String(x.invoiceNo || d.id),
        customerId: x.customerId ? String(x.customerId) : undefined,
        date: formatTs(x.createdAt),
        dateIso: formatTsIso(x.createdAt),
        createdAtMs: formatTsMs(x.createdAt),
        time: formatTsTime(x.createdAt),
        customerName: String(x.customerName || ''),
        customerPhone: String(x.customerPhone || ''),
        customerArea: String(x.customerArea || ''),
        createdBy: String(x.createdByName || ''),
        createdByUid: x.createdByUid ? String(x.createdByUid) : undefined,
        paymentStatus: (
          x.paymentStatus === 'Paid' || x.paymentStatus === 'Partial'
            ? x.paymentStatus
            : 'Credit'
        ) as InvoiceRecord['paymentStatus'],
        paymentMode: (
          x.paymentMode === 'Cash' ||
          x.paymentMode === 'UPI' ||
          x.paymentMode === 'Bank Transfer'
            ? x.paymentMode
            : 'Credit'
        ) as InvoiceRecord['paymentMode'],
        paidAmount: Number(x.paidAmount || 0),
        notes: x.notes ? String(x.notes) : undefined,
        items,
      });
    }
    return bills;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Atomic Transactional Billing:
 * 1. Allocates unique sequential bill ID via /counters/billing.
 * 2. Validates customer exists & every stock item has sufficient KG/BOX availability.
 * 3. Deducts stock quantity & increments soldQty safely.
 * 4. Updates customer totalPurchase, totalPaid, outstandingDue, and status.
 * 5. Writes bill header + line items subcollection + optional upfront payment entry.
 */
export async function createBillWithItems(input: {
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerArea: string;
  paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Credit';
  paidAmount: number;
  notes?: string;
  createdByName: string;
  actorRole?: UserRole;
  items: BillLineItem[];
}): Promise<InvoiceRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const validItems = input.items.filter((i) => i.qty > 0);
  if (validItems.length === 0) {
    throw new Error('Add at least one bill item with quantity greater than 0.');
  }

  const totalAmount = Math.round(
    validItems.reduce((sum, i) => sum + i.qty * i.rate, 0) * 100
  ) / 100;
  const paidClamped =
    input.paymentMode === 'Credit'
      ? 0
      : Math.min(Math.max(0, Number(input.paidAmount) || 0), totalAmount);
  const dueAdded = Math.round((totalAmount - paidClamped) * 100) / 100;
  const paymentStatus: InvoiceRecord['paymentStatus'] =
    input.paymentMode === 'Credit' || paidClamped === 0
      ? 'Credit'
      : paidClamped >= totalAmount
      ? 'Paid'
      : 'Partial';

  const year = new Date().getFullYear();

  try {
    const generatedNo = await runTransaction(db, async (tx) => {
      // Read counter
      const counterRef = doc(db, 'counters', 'billing');
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists()
        ? Number(counterSnap.data().lastNumber || 0) + 1
        : 1;
      const invoiceNo = `SNF-${year}-${String(nextNum).padStart(4, '0')}`;

      // Verify uniqueness of bill document
      const billRef = doc(db, 'bills', invoiceNo);
      const existingBillSnap = await tx.get(billRef);
      if (existingBillSnap.exists()) {
        throw new Error(`Duplicate bill number ${invoiceNo} detected. Please retry.`);
      }

      // Read customer
      const custRef = doc(db, 'customers', sanitizeId(input.customerId));
      const custSnap = await tx.get(custRef);
      if (!custSnap.exists()) {
        throw new Error('Selected customer no longer exists.');
      }

      // Read all unique referenced stock documents
      const uniqueIds = Array.from(new Set(validItems.map((i) => sanitizeId(i.stockId))));
      const stockMap = new Map<string, { ref: ReturnType<typeof doc>; data: Record<string, unknown> }>();
      for (const sid of uniqueIds) {
        const sRef = doc(db, 'fishStock', sid);
        const sSnap = await tx.get(sRef);
        if (!sSnap.exists()) {
          throw new Error(`Selected stock item "${sid}" no longer exists.`);
        }
        stockMap.set(sid, { ref: sRef, data: sSnap.data() as Record<string, unknown> });
      }

      // Aggregate required stock deductions & validate availability
      const deductMap = new Map<string, number>();
      for (const item of validItems) {
        const sid = sanitizeId(item.stockId);
        const entry = stockMap.get(sid)!;
        const stockUnit = assertValidUnit(String(entry.data.unit || 'KG'));
        const kgPerBox = Number(entry.data.kgPerBox || 10);
        const needed = convertStockQty(item.qty, assertValidUnit(item.unit), stockUnit, kgPerBox);
        deductMap.set(sid, roundQty((deductMap.get(sid) || 0) + needed));
      }

      for (const [sid, neededQty] of deductMap.entries()) {
        const entry = stockMap.get(sid)!;
        const availableQty = Number(entry.data.quantity || 0);
        if (neededQty > availableQty) {
          const speciesName = String(entry.data.species || sid);
          const stockUnit = assertValidUnit(String(entry.data.unit || 'KG'));
          throw new Error(
            `Insufficient stock for ${speciesName}: need ${neededQty} ${stockUnit}, available ${availableQty} ${stockUnit}.`
          );
        }
      }

      // WRITES START
      if (counterSnap.exists()) {
        tx.update(counterRef, { lastNumber: nextNum, updatedAt: serverTimestamp() });
      } else {
        tx.set(counterRef, { lastNumber: 1, updatedAt: serverTimestamp() });
      }

      for (const [sid, neededQty] of deductMap.entries()) {
        const entry = stockMap.get(sid)!;
        const curQty = Number(entry.data.quantity || 0);
        const curSold = Number(entry.data.soldQty || 0);
        const stockUnit = assertValidUnit(String(entry.data.unit || 'KG'));
        const nextQty = roundQty(curQty - neededQty);
        tx.update(entry.ref, {
          quantity: nextQty,
          soldQty: roundQty(curSold + neededQty),
          freshness: computeFreshness(nextQty, stockUnit),
          updatedByUid: uid,
          updatedAt: serverTimestamp(),
        });
      }

      const cData = custSnap.data();
      const newTotalPurchase = Math.round((Number(cData.totalPurchase || 0) + totalAmount) * 100) / 100;
      const newTotalPaid = Math.round((Number(cData.totalPaid || 0) + paidClamped) * 100) / 100;
      const newOutstanding = Math.round((Number(cData.outstandingDue || 0) + dueAdded) * 100) / 100;
      const todayLabel = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

      tx.update(custRef, {
        totalPurchase: newTotalPurchase,
        totalPaid: newTotalPaid,
        outstandingDue: newOutstanding,
        status: newOutstanding <= 0 ? 'Clear' : 'Due',
        lastBillDate: todayLabel,
        updatedAt: serverTimestamp(),
      });

      tx.set(billRef, {
        invoiceNo,
        customerId: sanitizeId(input.customerId),
        customerName: input.customerName.trim().slice(0, 100),
        customerPhone: input.customerPhone.trim().slice(0, 20),
        customerArea: input.customerArea.trim().slice(0, 80),
        paymentMode: input.paymentMode,
        paymentStatus,
        totalAmount,
        paidAmount: paidClamped,
        itemCount: validItems.length,
        ...(input.notes ? { notes: input.notes.trim().slice(0, 240) } : {}),
        createdByName: input.createdByName.trim().slice(0, 80),
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      validItems.forEach((item, idx) => {
        const itemRef = doc(db, 'bills', invoiceNo, 'items', `ITEM-${idx + 1}`);
        tx.set(itemRef, {
          stockId: sanitizeId(item.stockId),
          species: item.species.trim().slice(0, 80),
          qty: roundQty(item.qty),
          unit: assertValidUnit(item.unit),
          rate: Math.max(0, Number(item.rate)),
          lineTotal: Math.round(item.qty * item.rate * 100) / 100,
        });
      });

      if (paidClamped > 0 && input.paymentMode !== 'Credit') {
        const payRef = doc(db, 'payments', makeDocId('PAY'));
        tx.set(payRef, {
          customerId: sanitizeId(input.customerId),
          partyName: input.customerName.trim().slice(0, 100),
          partyType: 'Customer',
          invoiceRef: invoiceNo,
          amount: paidClamped,
          mode: input.paymentMode,
          recordedByName: input.createdByName.trim().slice(0, 80),
          recordedByUid: uid,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(
        doc(db, 'auditLogs', makeDocId('AUD')),
        makeAuditPayload({
          action: 'bill_created',
          entityType: 'bill',
          entityId: invoiceNo,
          summary: `Bill ${invoiceNo} for ${input.customerName}`,
          newValue: `Total INR ${totalAmount}, Paid INR ${paidClamped}, Mode ${input.paymentMode}`,
          actorUid: uid,
          actorName: input.createdByName,
          actorRole: input.actorRole || 'employee',
        })
      );

      return invoiceNo;
    });

    return {
      invoiceNo: generatedNo,
      customerId: sanitizeId(input.customerId),
      date: new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      customerArea: input.customerArea,
      createdBy: input.createdByName,
      paymentMode: input.paymentMode,
      paymentStatus,
      paidAmount: paidClamped,
      notes: input.notes,
      items: validItems,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Insufficient stock') ||
        error.message.includes('Duplicate bill') ||
        error.message.includes('no longer exists'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, 'bills');
  }
}

// Payments (Transactional balance update + immutable ledger record)
export async function fetchPayments(role: 'admin' | 'employee'): Promise<PaymentRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'payments';
  try {
    const q =
      role === 'admin'
        ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(200))
        : query(collection(db, path), where('recordedByUid', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        customerId: x.customerId ? String(x.customerId) : undefined,
        partyName: String(x.partyName || ''),
        partyType: (x.partyType === 'Supplier' ? 'Supplier' : 'Customer') as PaymentRecord['partyType'],
        invoiceRef: String(x.invoiceRef || ''),
        amount: Number(x.amount || 0),
        mode: (
          x.mode === 'Cash' || x.mode === 'Bank Transfer' ? x.mode : 'UPI'
        ) as PaymentRecord['mode'],
        date: `${formatTs(x.createdAt)} · ${formatTsTime(x.createdAt)}`,
        dateIso: formatTsIso(x.createdAt),
        createdAtMs: formatTsMs(x.createdAt),
        recordedBy: String(x.recordedByName || ''),
        recordedByUid: x.recordedByUid ? String(x.recordedByUid) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPayment(input: {
  customerId?: string;
  partyName: string;
  partyType: 'Customer' | 'Supplier';
  invoiceRef: string;
  amount: number;
  mode: 'Cash' | 'UPI' | 'Bank Transfer';
  recordedByName: string;
  actorRole?: UserRole;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const payAmount = Math.round(Number(input.amount) * 100) / 100;
  if (payAmount <= 0) {
    throw new Error('Payment amount must be greater than ₹0.');
  }
  const id = makeDocId('PAY');
  const path = `payments/${id}`;

  try {
    await runTransaction(db, async (tx) => {
      let prevDueLabel: string | undefined;
      let nextDueLabel: string | undefined;
      if (input.partyType === 'Customer' && input.customerId) {
        const custRef = doc(db, 'customers', sanitizeId(input.customerId));
        const custSnap = await tx.get(custRef);
        if (!custSnap.exists()) {
          throw new Error('Selected customer no longer exists.');
        }
        const cData = custSnap.data();
        const curPaid = Number(cData.totalPaid || 0);
        const curDue = Number(cData.outstandingDue || 0);
        const nextDue = Math.max(0, Math.round((curDue - payAmount) * 100) / 100);
        prevDueLabel = `Pending INR ${curDue}`;
        nextDueLabel = `Paid INR ${payAmount} (${input.mode}), New Pending INR ${nextDue}`;
        tx.update(custRef, {
          totalPaid: Math.round((curPaid + payAmount) * 100) / 100,
          outstandingDue: nextDue,
          status: nextDue <= 0 ? 'Clear' : 'Due',
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(doc(db, 'payments', id), {
        ...(input.customerId ? { customerId: sanitizeId(input.customerId) } : {}),
        partyName: input.partyName.trim().slice(0, 100),
        partyType: input.partyType,
        invoiceRef: input.invoiceRef.trim().slice(0, 40),
        amount: payAmount,
        mode: input.mode,
        recordedByName: input.recordedByName.trim().slice(0, 80),
        recordedByUid: uid,
        createdAt: serverTimestamp(),
      });

      tx.set(
        doc(db, 'auditLogs', makeDocId('AUD')),
        makeAuditPayload({
          action: 'payment_recorded',
          entityType: 'payment',
          entityId: id,
          summary: `${input.partyType} payment from/to ${input.partyName}`,
          previousValue: prevDueLabel,
          newValue: nextDueLabel || `INR ${payAmount} via ${input.mode}`,
          actorUid: uid,
          actorName: input.recordedByName,
          actorRole: input.actorRole || 'employee',
        })
      );
    });
    return id;
  } catch (error) {
    if (error instanceof Error && error.message.includes('no longer exists')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Expenses (Admin only — create & edit/correct logged immutably to auditLogs)
export async function fetchExpenses(): Promise<ExpenseRecord[]> {
  const path = 'expenses';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      const rawDate = x.expenseDate ? String(x.expenseDate) : formatTsIso(x.createdAt);
      return {
        id: d.id,
        title: String(x.title || ''),
        description: x.description ? String(x.description) : undefined,
        category: normalizeExpenseCategory(String(x.category || 'Other')),
        amount: Number(x.amount || 0),
        date: rawDate || formatTs(x.createdAt),
        expenseDate: rawDate,
        createdAtMs: formatTsMs(x.createdAt),
        paidTo: String(x.paidTo || ''),
        mode: (
          x.mode === 'UPI' || x.mode === 'Bank Transfer' ? x.mode : 'Cash'
        ) as ExpenseRecord['mode'],
        updatedAt: x.updatedAt ? `${formatTs(x.updatedAt)} · ${formatTsTime(x.updatedAt)}` : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createExpense(input: {
  title: string;
  description?: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  paidTo: string;
  mode: ExpenseRecord['mode'];
  actorName?: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const id = makeDocId('EXP');
  const path = `expenses/${id}`;
  const cleanAmount = Math.round(Math.max(1, Number(input.amount)) * 100) / 100;
  const cleanDate = (input.expenseDate || getLocalIsoDate()).slice(0, 20);
  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'expenses', id), {
        title: input.title.trim().slice(0, 120),
        ...(input.description?.trim() ? { description: input.description.trim().slice(0, 240) } : {}),
        category: input.category,
        amount: cleanAmount,
        expenseDate: cleanDate,
        paidTo: (input.paidTo || 'Vendor').trim().slice(0, 80),
        mode: input.mode,
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(
        doc(db, 'auditLogs', makeDocId('AUD')),
        makeAuditPayload({
          action: 'expense_created',
          entityType: 'expense',
          entityId: id,
          summary: `Logged ${input.category} expense: ${input.title}`,
          newValue: `INR ${cleanAmount} (${input.mode}) on ${cleanDate}`,
          actorUid: uid,
          actorName: input.actorName || 'Admin',
          actorRole: 'admin',
        })
      );
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpense(
  expenseId: string,
  next: {
    title: string;
    description?: string;
    category: ExpenseCategory;
    amount: number;
    expenseDate: string;
    paidTo: string;
    mode: ExpenseRecord['mode'];
  },
  actorName = 'Admin'
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const cleanId = sanitizeId(expenseId);
  const path = `expenses/${cleanId}`;
  const cleanAmount = Math.round(Math.max(1, Number(next.amount)) * 100) / 100;
  const cleanDate = (next.expenseDate || getLocalIsoDate()).slice(0, 20);
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'expenses', cleanId);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Expense record was not found.');
      }
      const prev = snap.data();
      tx.update(ref, {
        title: next.title.trim().slice(0, 120),
        description: (next.description || '').trim().slice(0, 240),
        category: next.category,
        amount: cleanAmount,
        expenseDate: cleanDate,
        paidTo: (next.paidTo || 'Vendor').trim().slice(0, 80),
        mode: next.mode,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
      tx.set(
        doc(db, 'auditLogs', makeDocId('AUD')),
        makeAuditPayload({
          action: 'expense_updated',
          entityType: 'expense',
          entityId: cleanId,
          summary: `Edited expense: ${next.title}`,
          previousValue: `${prev.category} · INR ${prev.amount} (${prev.mode}) · ${prev.expenseDate || ''}`,
          newValue: `${next.category} · INR ${cleanAmount} (${next.mode}) · ${cleanDate}`,
          actorUid: uid,
          actorName,
          actorRole: 'admin',
        })
      );
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('not found')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Audit History (Admin read-only)
export async function fetchAuditLogs(): Promise<AuditLogRecord[]> {
  const path = 'auditLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        action: String(x.action || 'expense_created') as AuditLogRecord['action'],
        entityType: String(x.entityType || 'expense') as AuditLogRecord['entityType'],
        entityId: String(x.entityId || ''),
        summary: String(x.summary || ''),
        previousValue: x.previousValue ? String(x.previousValue) : undefined,
        newValue: x.newValue ? String(x.newValue) : undefined,
        actorUid: String(x.actorUid || ''),
        actorName: String(x.actorName || 'Staff'),
        actorRole: x.actorRole === 'employee' ? 'employee' : 'admin',
        date: `${formatTs(x.createdAt)} · ${formatTsTime(x.createdAt)}`,
        createdAtMs: formatTsMs(x.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchEmployees(): Promise<EmployeeRecord[]> {
  const path = 'employees';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const x = d.data();
      return {
        uid: d.id,
        displayName: String(x.displayName || 'Employee'),
        phoneNumber: String(x.phoneNumber || ''),
        active: Boolean(x.active),
        assignedByUid: String(x.assignedByUid || ''),
        createdAt: formatTs(x.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function assignEmployee(input: {
  uid: string;
  displayName: string;
  phoneNumber: string;
}): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Not signed in.');
  const cleanUid = sanitizeId(input.uid.trim());
  if (!cleanUid || cleanUid.length < 4) {
    throw new Error('Enter a valid Firebase UID.');
  }
  const path = `employees/${cleanUid}`;
  try {
    await setDoc(doc(db, 'employees', cleanUid), {
      displayName: input.displayName.trim().slice(0, 80),
      phoneNumber: input.phoneNumber.trim().slice(0, 20),
      active: true,
      assignedByUid: adminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleEmployeeActive(
  emp: EmployeeRecord,
  nextActive: boolean
): Promise<void> {
  const path = `employees/${sanitizeId(emp.uid)}`;
  try {
    await updateDoc(doc(db, 'employees', sanitizeId(emp.uid)), {
      active: Boolean(nextActive),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeEmployee(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'employees', sanitizeId(uid)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `employees/${uid}`);
  }
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  companyName: 'SUGA NATIONAL FISH',
  brandName: 'SNF',
  phone: '+91 98420 55108',
  address: 'Wholesale Fish Market, Stall 14 & 15, Harbour Road',
  email: '',
  gstNumber: '',
  footerNote: 'Thank you for your business. Goods once sold are subject to harbor market terms.',
  logoDataUrl: '',
};

export async function fetchCompanySettings(): Promise<CompanySettings> {
  const path = 'companySettings/profile';
  try {
    const snap = await getDoc(doc(db, 'companySettings', 'profile'));
    if (!snap.exists()) {
      return { ...DEFAULT_COMPANY_SETTINGS };
    }
    const x = snap.data();
    return {
      companyName: String(x.companyName || DEFAULT_COMPANY_SETTINGS.companyName),
      brandName: String(x.brandName || DEFAULT_COMPANY_SETTINGS.brandName),
      phone: String(x.phone || ''),
      address: String(x.address || ''),
      email: x.email ? String(x.email) : '',
      gstNumber: x.gstNumber ? String(x.gstNumber) : '',
      footerNote: x.footerNote ? String(x.footerNote) : DEFAULT_COMPANY_SETTINGS.footerNote,
      logoDataUrl: x.logoDataUrl ? String(x.logoDataUrl) : '',
      updatedAt: x.updatedAt ? formatTs(x.updatedAt) : undefined,
      updatedByUid: x.updatedByUid ? String(x.updatedByUid) : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCompanySettings(
  next: CompanySettings,
  actorName: string
): Promise<CompanySettings> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const companyName = next.companyName.trim().slice(0, 100);
  const brandName = next.brandName.trim().slice(0, 30);
  if (companyName.length < 2 || brandName.length < 1) {
    throw new Error('Company Name and Brand Name are required.');
  }
  const logoDataUrl = (next.logoDataUrl || '').trim();
  if (
    logoDataUrl &&
    !/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(logoDataUrl)
  ) {
    throw new Error('Logo must be a valid PNG, JPEG, or WebP image.');
  }
  if (logoDataUrl.length > 350000) {
    throw new Error('Logo image is too large after compression. Choose a smaller image.');
  }

  const payload = {
    companyName,
    brandName,
    phone: (next.phone || '').trim().slice(0, 30),
    address: (next.address || '').trim().slice(0, 220),
    email: (next.email || '').trim().slice(0, 100),
    gstNumber: (next.gstNumber || '').trim().slice(0, 40),
    footerNote: (next.footerNote || '').trim().slice(0, 200),
    logoDataUrl,
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  const path = 'companySettings/profile';
  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'companySettings', 'profile'), payload);
      tx.set(
        doc(db, 'auditLogs', makeDocId('AUD')),
        makeAuditPayload({
          action: 'company_settings_updated',
          entityType: 'company_settings',
          entityId: 'profile',
          summary: `Updated company profile: ${companyName} (${brandName})`,
          newValue: logoDataUrl ? 'Logo uploaded / updated' : 'No logo (temporary placeholder)',
          actorUid: uid,
          actorName: actorName || 'Admin',
          actorRole: 'admin',
        })
      );
    });
    return {
      ...next,
      companyName,
      brandName,
      phone: payload.phone,
      address: payload.address,
      email: payload.email,
      gstNumber: payload.gstNumber,
      footerNote: payload.footerNote,
      logoDataUrl,
      updatedByUid: uid,
      updatedAt: 'Just now',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCustomerConsent(
  customerId: string,
  consent: { whatsappConsent: boolean; smsConsent: boolean }
): Promise<void> {
  const cleanId = sanitizeId(customerId);
  const path = `customers/${cleanId}`;
  try {
    await updateDoc(doc(db, 'customers', cleanId), {
      whatsappConsent: Boolean(consent.whatsappConsent),
      smsConsent: Boolean(consent.smsConsent),
      consentUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchNotificationSettings(): Promise<NotificationSettings> {
  const path = 'notificationSettings/config';
  try {
    const snap = await getDoc(doc(db, 'notificationSettings', 'config'));
    if (!snap.exists()) {
      return {
        ...DEFAULT_NOTIFICATION_SETTINGS,
        events: { ...DEFAULT_NOTIFICATION_SETTINGS.events },
        templates: { ...DEFAULT_NOTIFICATION_SETTINGS.templates },
      };
    }
    const x = snap.data();
    const rawEvents = (x.events || {}) as Record<string, unknown>;
    const rawTemplates = (x.templates || {}) as Record<string, unknown>;
    return {
      whatsappEnabled: Boolean(x.whatsappEnabled),
      smsEnabled: Boolean(x.smsEnabled),
      events: {
        invoice_share:
          typeof rawEvents.invoice_share === 'boolean'
            ? rawEvents.invoice_share
            : DEFAULT_NOTIFICATION_SETTINGS.events.invoice_share,
        order_confirmation:
          typeof rawEvents.order_confirmation === 'boolean'
            ? rawEvents.order_confirmation
            : DEFAULT_NOTIFICATION_SETTINGS.events.order_confirmation,
        order_status:
          typeof rawEvents.order_status === 'boolean'
            ? rawEvents.order_status
            : DEFAULT_NOTIFICATION_SETTINGS.events.order_status,
        payment_reminder:
          typeof rawEvents.payment_reminder === 'boolean'
            ? rawEvents.payment_reminder
            : DEFAULT_NOTIFICATION_SETTINGS.events.payment_reminder,
        payment_confirmation:
          typeof rawEvents.payment_confirmation === 'boolean'
            ? rawEvents.payment_confirmation
            : DEFAULT_NOTIFICATION_SETTINGS.events.payment_confirmation,
      },
      templates: {
        invoice_share: String(
          rawTemplates.invoice_share || DEFAULT_NOTIFICATION_SETTINGS.templates.invoice_share
        ),
        order_confirmation: String(
          rawTemplates.order_confirmation || DEFAULT_NOTIFICATION_SETTINGS.templates.order_confirmation
        ),
        order_status: String(
          rawTemplates.order_status || DEFAULT_NOTIFICATION_SETTINGS.templates.order_status
        ),
        payment_reminder: String(
          rawTemplates.payment_reminder || DEFAULT_NOTIFICATION_SETTINGS.templates.payment_reminder
        ),
        payment_confirmation: String(
          rawTemplates.payment_confirmation ||
            DEFAULT_NOTIFICATION_SETTINGS.templates.payment_confirmation
        ),
      },
      updatedAt: x.updatedAt ? formatTs(x.updatedAt) : undefined,
      updatedByUid: x.updatedByUid ? String(x.updatedByUid) : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveNotificationSettings(
  next: NotificationSettings,
  actorName: string
): Promise<NotificationSettings> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const path = 'notificationSettings/config';
  const payload = {
    whatsappEnabled: Boolean(next.whatsappEnabled),
    smsEnabled: Boolean(next.smsEnabled),
    events: {
      invoice_share: Boolean(next.events.invoice_share),
      order_confirmation: Boolean(next.events.order_confirmation),
      order_status: Boolean(next.events.order_status),
      payment_reminder: Boolean(next.events.payment_reminder),
      payment_confirmation: Boolean(next.events.payment_confirmation),
    },
    templates: {
      invoice_share: String(next.templates.invoice_share || '').trim().slice(0, 800),
      order_confirmation: String(next.templates.order_confirmation || '').trim().slice(0, 800),
      order_status: String(next.templates.order_status || '').trim().slice(0, 800),
      payment_reminder: String(next.templates.payment_reminder || '').trim().slice(0, 800),
      payment_confirmation: String(next.templates.payment_confirmation || '').trim().slice(0, 800),
    },
    updatedByUid: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'notificationSettings', 'config'), payload);
      tx.set(
        doc(db, 'auditLogs', makeDocId('AUD')),
        makeAuditPayload({
          action: 'notification_settings_updated',
          entityType: 'notification_settings',
          entityId: 'config',
          summary: `Updated WhatsApp (${payload.whatsappEnabled ? 'ON' : 'OFF'}) & SMS (${payload.smsEnabled ? 'ON' : 'OFF'}) settings`,
          actorUid: uid,
          actorName: actorName || 'Admin',
          actorRole: 'admin',
        })
      );
    });
    return {
      ...next,
      whatsappEnabled: payload.whatsappEnabled,
      smsEnabled: payload.smsEnabled,
      events: payload.events,
      templates: payload.templates,
      updatedByUid: uid,
      updatedAt: 'Just now',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordNotificationLog(input: {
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
  sentByName: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in.');
  const id = makeDocId('NTF');
  const path = `notificationLogs/${id}`;
  try {
    await setDoc(doc(db, 'notificationLogs', id), {
      channel: input.channel,
      eventType: input.eventType,
      ...(input.customerId ? { customerId: sanitizeId(input.customerId) } : {}),
      customerName: input.customerName.trim().slice(0, 100) || 'Customer',
      recipientPhone: input.recipientPhone.trim().slice(0, 24) || 'Unknown',
      ...(input.invoiceRef ? { invoiceRef: input.invoiceRef.trim().slice(0, 40) } : {}),
      messagePreview: input.messagePreview.trim().slice(0, 400) || '-',
      status: input.status,
      ...(input.provider ? { provider: input.provider.trim().slice(0, 60) } : {}),
      ...(input.providerMessageId
        ? { providerMessageId: input.providerMessageId.trim().slice(0, 120) }
        : {}),
      ...(input.errorReason ? { errorReason: input.errorReason.trim().slice(0, 200) } : {}),
      consentVerified: Boolean(input.consentVerified),
      sentByUid: uid,
      sentByName: (input.sentByName || 'Staff').trim().slice(0, 80),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchNotificationLogs(
  role: 'admin' | 'employee'
): Promise<NotificationLogRecord[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  const path = 'notificationLogs';
  try {
    const q =
      role === 'admin'
        ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(100))
        : query(collection(db, path), where('sentByUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          id: d.id,
          channel: (x.channel === 'sms' ? 'sms' : 'whatsapp') as NotificationChannel,
          eventType: String(x.eventType || 'invoice_share') as NotificationEventType,
          customerId: x.customerId ? String(x.customerId) : undefined,
          customerName: String(x.customerName || 'Customer'),
          recipientPhone: String(x.recipientPhone || ''),
          invoiceRef: x.invoiceRef ? String(x.invoiceRef) : undefined,
          messagePreview: String(x.messagePreview || ''),
          status: String(x.status || 'failed') as NotificationStatus,
          provider: x.provider ? String(x.provider) : undefined,
          providerMessageId: x.providerMessageId ? String(x.providerMessageId) : undefined,
          errorReason: x.errorReason ? String(x.errorReason) : undefined,
          consentVerified: Boolean(x.consentVerified),
          sentByUid: String(x.sentByUid || ''),
          sentByName: String(x.sentByName || 'Staff'),
          date: `${formatTs(x.createdAt)} · ${formatTsTime(x.createdAt)}`,
          createdAtMs: formatTsMs(x.createdAt),
        };
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
