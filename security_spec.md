# SNF Business Manager — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Zero Client Self-Promotion:** No authenticated user can create, update, or delete `/admins/{uid}` or `/employees/{uid}` (except Admins managing `/employees/{uid}`). User profile documents (`/users/{uid}`) hold preferences only and carry NO trusted `role` field.
2. **Strict Role Separation:**
   - **Admin** (`/admins/{uid}` exists): Full read/write across all operational collections.
   - **Employee** (`/employees/{uid}` exists and `active == true`): May read `customers` and `fishStock`, create `bills` + `bills/{billId}/items`, create `Customer` `payments`, and list/read only the bills and payments they created.
   - **Unassigned / Pending Users**: Signed in via Phone OTP, but neither in `/admins` nor active in `/employees` — zero access to business collections. They can only read/write their own `/users/{uid}` preferences doc and check their own `/admins/{uid}` and `/employees/{uid}` marker docs.
3. **Immutable Employee History:** Employees **cannot** `update` or `delete` any `bills`, `bills/{billId}/items`, or `payments` document.
4. **Unit Enforcement:** Every `unit` and `preferredUnit` field across `fishStock`, `suppliers`, `billItems`, and `users` must be strictly `'KG'` or `'BOX'`.
5. **Temporal & Identity Integrity:** `createdAt` and `updatedAt` must equal `request.time`; `createdByUid` / `recordedByUid` must equal `request.auth.uid` on create and remain immutable on update.
6. **Master Gate on Subcollections:** Access to `/bills/{billId}/items/{itemId}` checks the parent `/bills/{billId}` document (`existsAfter` on create, `get` on read).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Promotion:** Authenticated user calls `setDoc(doc(db, 'admins', myUid), { note: 'owner' })` -> MUST return `PERMISSION_DENIED`.
2. **Self-Employee Promotion:** Authenticated user calls `setDoc(doc(db, 'employees', myUid), { active: true, ... })` -> MUST return `PERMISSION_DENIED`.
3. **Shadow Role Field in Profile:** User writes `{ uid, displayName, role: 'admin', ... }` to `/users/{uid}` -> MUST return `PERMISSION_DENIED` (`hasOnly` rejects `role`).
4. **Employee Bill Edit:** Active employee calls `updateDoc(doc(db, 'bills', billId), { paidAmount: 0 })` -> MUST return `PERMISSION_DENIED`.
5. **Employee Bill Delete:** Active employee calls `deleteDoc(doc(db, 'bills', billId))` -> MUST return `PERMISSION_DENIED`.
6. **Employee Payment Edit:** Active employee calls `updateDoc(doc(db, 'payments', payId), { amount: 1 })` -> MUST return `PERMISSION_DENIED`.
7. **Employee Payment Delete:** Active employee calls `deleteDoc(doc(db, 'payments', payId))` -> MUST return `PERMISSION_DENIED`.
8. **Employee Supplier Payout Spoof:** Active employee creates `/payments/{id}` with `{ partyType: 'Supplier', amount: 50000, ... }` -> MUST return `PERMISSION_DENIED`.
9. **Employee Reads Expenses / Suppliers / Purchases:** Active employee queries `/expenses`, `/suppliers`, or `/purchases` -> MUST return `PERMISSION_DENIED`.
10. **Forbidden Unit Injection:** Admin or Employee attempts to create a `fishStock` or `billItems` doc with `unit: 'CRATE'` -> MUST return `PERMISSION_DENIED`.
11. **Identity Spoofing on Bill Create:** Employee creates a bill with `createdByUid: 'someone-else-uid'` -> MUST return `PERMISSION_DENIED`.
12. **Client Timestamp Spoofing & Oversized ID:** Attacker creates a bill at `/bills/AAAA...(200 chars)` or with `createdAt: '2020-01-01'` -> MUST return `PERMISSION_DENIED`.

## 3. Red Team Audit Checklist
- Global default-deny rule placed first inside `match /databases/{database}/documents`.
- Every `allow list` enforces `isAdmin()` or explicit `resource.data.createdByUid == request.auth.uid` / `recordedByUid == request.auth.uid` (no blanket `isSignedIn()` reads).
- Every `update` block begins with `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly(...)`.
- Every string field enforces `.size() <= MAX`.
- PII in `/users/{uid}` is readable only by `request.auth.uid == uid` or `isAdmin()`.
- `admins/{uid}` blocks all client writes (`allow write: if false`).
