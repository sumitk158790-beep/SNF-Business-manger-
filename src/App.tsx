import React, { useCallback, useEffect, useState } from 'react';
import {
  BatteryFull,
  Layers,
  Loader2,
  Menu,
  ShieldCheck,
  Signal,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import { SCREEN_DIRECTORY } from './data/mockData';
import type {
  AuditLogRecord,
  CompanySettings,
  CustomerRecord,
  EmployeeRecord,
  ExpenseRecord,
  FishStockItem,
  InvoiceRecord,
  NotificationLogRecord,
  NotificationSettings,
  PaymentRecord,
  PurchaseRecord,
  ScreenId,
  ScreenMeta,
  SupplierRecord,
} from './types/snf';
import { BrandEmblem, InlineToast, MobileBottomNav } from './components/common/PhoneUI';
import {
  LoginScreen,
  OtpScreen,
  PendingApprovalScreen,
  SplashScreen,
} from './screens/AuthAndSplash';
import { AdminDashboard, EmployeeDashboard } from './screens/Dashboards';
import {
  CustomerManagementScreen,
  FishStockScreen,
  PurchaseEntryScreen,
  SupplierManagementScreen,
} from './screens/MastersAndStock';
import {
  CreateBillScreen,
  InvoicePreviewScreen,
  PaymentEntryScreen,
} from './screens/BillingAndInvoice';
import {
  ExpenseManagementScreen,
  ProfileSettingsScreen,
  ReportsScreen,
} from './screens/FinanceAndProfile';
import { CompanySettingsScreen } from './screens/CompanySettingsScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { DEFAULT_NOTIFICATION_SETTINGS } from './lib/notificationTemplates';
import { useAuth } from './context/AuthContext';
import {
  assignEmployee,
  createBillWithItems,
  createCustomer,
  createExpense,
  createFishStockItem,
  createPayment,
  createSupplier,
  DEFAULT_COMPANY_SETTINGS,
  fetchAuditLogs,
  fetchBills,
  fetchCompanySettings,
  fetchCustomers,
  fetchEmployees,
  fetchExpenses,
  fetchFishStock,
  fetchNotificationLogs,
  fetchNotificationSettings,
  fetchPayments,
  fetchPurchases,
  fetchSuppliers,
  initializeCoreFishTypes,
  recordNotificationLog,
  recordPurchaseTransaction,
  revokeEmployee,
  saveCompanySettings,
  saveNotificationSettings,
  toggleEmployeeActive,
  updateCustomerConsent,
  updateExpense,
  updateFishStockConfig,
} from './lib/snfService';
import { formatReadableFirestoreError } from './lib/firestoreError';
import { FIREBASE_META } from './lib/firebase';

const GROUPS: ScreenMeta['group'][] = [
  'Onboarding & Auth',
  'Dashboards',
  'Masters & Stock',
  'Billing & Finance',
  'Account',
];

export default function App() {
  const { user, authReady, role, displayName, firestoreReachable } = useAuth();

  const [activeScreen, setActiveScreen] = useState<ScreenId>('splash');
  const [history, setHistory] = useState<ScreenId[]>([]);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [e164Phone, setE164Phone] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [stock, setStock] = useState<FishStockItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [companySettings, setCompanySettings] = useState<CompanySettings>(
    DEFAULT_COMPANY_SETTINGS
  );
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    DEFAULT_NOTIFICATION_SETTINGS
  );
  const [notificationLogs, setNotificationLogs] = useState<NotificationLogRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Keep current screen aligned with verified Firebase Auth state
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      if (activeScreen !== 'splash' && activeScreen !== 'login' && activeScreen !== 'otp') {
        setActiveScreen('login');
      }
      setCustomers([]);
      setSuppliers([]);
      setStock([]);
      setInvoices([]);
      setPayments([]);
      setExpenses([]);
      setPurchases([]);
      setAuditLogs([]);
      setEmployees([]);
      setCompanySettings(DEFAULT_COMPANY_SETTINGS);
      setNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
      setNotificationLogs([]);
      return;
    }
    if (role === 'admin' && (activeScreen === 'splash' || activeScreen === 'login' || activeScreen === 'otp' || activeScreen === 'employee_dashboard')) {
      setActiveScreen('admin_dashboard');
    } else if (
      role === 'employee' &&
      (activeScreen === 'splash' ||
        activeScreen === 'login' ||
        activeScreen === 'otp' ||
        activeScreen === 'admin_dashboard' ||
        activeScreen === 'suppliers' ||
        activeScreen === 'purchase_entry' ||
        activeScreen === 'expenses' ||
        activeScreen === 'reports' ||
        activeScreen === 'company_settings' ||
        activeScreen === 'notifications')
    ) {
      setActiveScreen('employee_dashboard');
    }
  }, [authReady, user, role, activeScreen]);

  const loadWorkspaceData = useCallback(async () => {
    if (!authReady || !user || (role !== 'admin' && role !== 'employee')) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const [custList, stockList, billList, payList, companyDoc, notifCfg, notifList] =
        await Promise.all([
          fetchCustomers(),
          fetchFishStock(),
          fetchBills(role),
          fetchPayments(role),
          fetchCompanySettings(),
          fetchNotificationSettings(),
          fetchNotificationLogs(role),
        ]);
      setCustomers(custList);
      setStock(stockList);
      setInvoices(billList);
      setPayments(payList);
      setCompanySettings(companyDoc);
      setNotificationSettings(notifCfg);
      setNotificationLogs(notifList);

      if (role === 'admin') {
        const [supList, expList, purList, auditList, empList] = await Promise.all([
          fetchSuppliers(),
          fetchExpenses(),
          fetchPurchases(),
          fetchAuditLogs(),
          fetchEmployees(),
        ]);
        setSuppliers(supList);
        setExpenses(expList);
        setPurchases(purList);
        setAuditLogs(auditList);
        setEmployees(empList);
      } else {
        setSuppliers([]);
        setExpenses([]);
        setPurchases([]);
        setAuditLogs([]);
        setEmployees([]);
      }
    } catch (err) {
      setDataError(formatReadableFirestoreError(err));
    } finally {
      setLoadingData(false);
    }
  }, [authReady, user, role]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  const allowedForScreen = (meta: ScreenMeta): boolean => {
    if (!user) return meta.access === 'Public';
    if (role === 'pending') return false;
    if (role === 'admin') return meta.id !== 'employee_dashboard';
    if (role === 'employee') {
      return (
        meta.id === 'employee_dashboard' ||
        meta.id === 'customers' ||
        meta.id === 'stock' ||
        meta.id === 'create_bill' ||
        meta.id === 'invoice_preview' ||
        meta.id === 'payment_entry' ||
        meta.id === 'profile'
      );
    }
    return false;
  };

  const navigate = (next: ScreenId) => {
    const meta = SCREEN_DIRECTORY.find((s) => s.id === next);
    if (!meta) return;
    if (!user && meta.access !== 'Public') {
      setToast('Sign in with your mobile number first.');
      setActiveScreen('login');
      return;
    }
    if (user && role === 'employee' && meta.access === 'Admin Only') {
      setToast('Restricted: Admin access required.');
      return;
    }
    if (next === activeScreen) return;
    setHistory((prev) => [...prev.slice(-12), activeScreen]);
    setActiveScreen(next);
    setMobileDrawerOpen(false);
  };

  const goBack = () => {
    if (history.length > 0) {
      const prevScreen = history[history.length - 1];
      setHistory((prev) => prev.slice(0, -1));
      setActiveScreen(prevScreen);
      return;
    }
    setActiveScreen(role === 'admin' ? 'admin_dashboard' : 'employee_dashboard');
  };

  const activeMeta =
    SCREEN_DIRECTORY.find((s) => s.id === activeScreen) ?? SCREEN_DIRECTORY[0];

  const isAuthScreen =
    activeScreen === 'splash' || activeScreen === 'login' || activeScreen === 'otp';

  const renderScreen = () => {
    if (!authReady) {
      return (
        <div className="h-full w-full bg-[#061021] text-white flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-[#EAD08B]" />
          <p className="text-[12.5px] text-slate-300">Connecting to Firebase...</p>
        </div>
      );
    }

    if (user && role === 'pending') {
      return <PendingApprovalScreen onShowToast={setToast} />;
    }

    if (!user) {
      if (activeScreen === 'login') {
        return (
          <LoginScreen
            phoneNumber={phoneNumber}
            onPhoneChange={setPhoneNumber}
            onNavigate={navigate}
            onOtpSent={setE164Phone}
          />
        );
      }
      if (activeScreen === 'otp') {
        return (
          <OtpScreen
            e164Phone={e164Phone}
            onNavigate={navigate}
            onShowToast={setToast}
          />
        );
      }
      return <SplashScreen onNavigate={navigate} />;
    }

    const effectiveRole: 'admin' | 'employee' = role === 'admin' ? 'admin' : 'employee';

    switch (activeScreen) {
      case 'admin_dashboard':
        return (
          <AdminDashboard
            adminLabel={displayName}
            stock={stock}
            customers={customers}
            invoices={invoices}
            payments={payments}
            expenses={expenses}
            loading={loadingData}
            onRefresh={() => void loadWorkspaceData()}
            onNavigate={navigate}
            onOpenInvoice={(inv) => {
              setSelectedInvoice(inv);
              navigate('invoice_preview');
            }}
          />
        );
      case 'employee_dashboard':
        return (
          <EmployeeDashboard
            employeeLabel={displayName}
            stock={stock}
            invoices={invoices}
            payments={payments}
            loading={loadingData}
            onRefresh={() => void loadWorkspaceData()}
            onNavigate={navigate}
            onOpenInvoice={(inv) => {
              setSelectedInvoice(inv);
              navigate('invoice_preview');
            }}
          />
        );
      case 'customers':
        return (
          <CustomerManagementScreen
            customers={customers}
            invoices={invoices}
            payments={payments}
            role={effectiveRole}
            onAddCustomer={async (c) => {
              await createCustomer(c);
              await loadWorkspaceData();
            }}
            onUpdateConsent={async (customerId, consent) => {
              await updateCustomerConsent(customerId, consent);
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onNavigate={navigate}
            onOpenInvoice={(inv) => {
              setSelectedInvoice(inv);
              navigate('invoice_preview');
            }}
            onShowToast={setToast}
          />
        );
      case 'suppliers':
        return (
          <SupplierManagementScreen
            suppliers={suppliers}
            onAddSupplier={async (s) => {
              await createSupplier(s);
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onNavigate={navigate}
            onShowToast={setToast}
          />
        );
      case 'stock':
        return (
          <FishStockScreen
            stock={stock}
            role={effectiveRole}
            onAddStock={async (item) => {
              await createFishStockItem(item);
              await loadWorkspaceData();
            }}
            onInitDefaults={async () => {
              await initializeCoreFishTypes();
              await loadWorkspaceData();
            }}
            onUpdateConfig={async (stockId, patch) => {
              await updateFishStockConfig(stockId, patch, displayName);
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onShowToast={setToast}
          />
        );
      case 'purchase_entry':
        return (
          <PurchaseEntryScreen
            suppliers={suppliers}
            stock={stock}
            onSavePurchase={async (input) => {
              await recordPurchaseTransaction({ ...input, actorName: displayName });
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onNavigate={navigate}
            onShowToast={setToast}
          />
        );
      case 'create_bill':
        return (
          <CreateBillScreen
            customers={customers}
            stock={stock}
            companySettings={companySettings}
            role={effectiveRole}
            staffName={displayName}
            onBack={goBack}
            onSaveBill={async (input) => {
              const saved = await createBillWithItems({ ...input, actorRole: effectiveRole });
              setSelectedInvoice(saved);
              await loadWorkspaceData();
              navigate('invoice_preview');
            }}
            onShowToast={setToast}
          />
        );
      case 'invoice_preview':
        return (
          <InvoicePreviewScreen
            invoice={selectedInvoice}
            customers={customers}
            companySettings={companySettings}
            notificationSettings={notificationSettings}
            staffName={displayName}
            role={effectiveRole}
            onLogNotification={async (entry) => {
              await recordNotificationLog(entry);
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onNavigate={navigate}
            onShowToast={setToast}
          />
        );
      case 'payment_entry':
        return (
          <PaymentEntryScreen
            customers={customers}
            suppliers={suppliers}
            payments={payments}
            role={effectiveRole}
            staffName={displayName}
            onAddPayment={async (p) => {
              await createPayment({ ...p, actorRole: effectiveRole });
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onShowToast={setToast}
          />
        );
      case 'expenses':
        return (
          <ExpenseManagementScreen
            expenses={expenses}
            onAddExpense={async (e) => {
              await createExpense({ ...e, actorName: displayName });
              await loadWorkspaceData();
            }}
            onUpdateExpense={async (id, next) => {
              await updateExpense(id, next, displayName);
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onShowToast={setToast}
          />
        );
      case 'reports':
        return (
          <ReportsScreen
            customers={customers}
            suppliers={suppliers}
            stock={stock}
            invoices={invoices}
            purchases={purchases}
            payments={payments}
            expenses={expenses}
            auditLogs={auditLogs}
            onBack={goBack}
            onShowToast={setToast}
          />
        );
      case 'profile':
        return (
          <ProfileSettingsScreen
            role={effectiveRole}
            companySettings={companySettings}
            employees={employees}
            onOpenCompanySettings={() => navigate('company_settings')}
            onOpenNotifications={() => navigate('notifications')}
            onAssignEmployee={async (input) => {
              await assignEmployee(input);
              await loadWorkspaceData();
            }}
            onToggleEmployee={async (emp, nextActive) => {
              await toggleEmployeeActive(emp, nextActive);
              await loadWorkspaceData();
            }}
            onRevokeEmployee={async (uid) => {
              await revokeEmployee(uid);
              await loadWorkspaceData();
            }}
            onSignedOut={() => {
              setActiveScreen('login');
              setHistory([]);
            }}
            onShowToast={setToast}
          />
        );
      case 'company_settings':
        return (
          <CompanySettingsScreen
            settings={companySettings}
            onSave={async (next) => {
              const saved = await saveCompanySettings(next, displayName);
              setCompanySettings(saved);
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onShowToast={setToast}
          />
        );
      case 'notifications':
        return (
          <NotificationsScreen
            settings={notificationSettings}
            companySettings={companySettings}
            customers={customers}
            invoices={invoices}
            logs={notificationLogs}
            staffName={displayName}
            onSaveSettings={async (next) => {
              const saved = await saveNotificationSettings(next, displayName);
              setNotificationSettings(saved);
              await loadWorkspaceData();
            }}
            onLogNotification={async (entry) => {
              await recordNotificationLog(entry);
              await loadWorkspaceData();
            }}
            onUpdateCustomerConsent={async (customerId, consent) => {
              await updateCustomerConsent(customerId, consent);
              await loadWorkspaceData();
            }}
            onBack={goBack}
            onShowToast={setToast}
          />
        );
      default:
        return <SplashScreen onNavigate={navigate} />;
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#071226] text-white flex overflow-x-hidden">
      {/* Desktop Left Screen Navigator */}
      <aside className="hidden md:flex w-[276px] shrink-0 flex-col bg-[#061021] border-r border-white/10 h-screen sticky top-0">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <BrandEmblem size={40} />
          <div className="min-w-0">
            <h1 className="text-[14px] font-bold tracking-tight text-white truncate">
              SNF Business Manager
            </h1>
            <p className="text-[11px] text-[#EAD08B] truncate">
              SUGA NATIONAL FISH
            </p>
          </div>
        </div>

        <nav
          aria-label="Screen directory"
          className="flex-1 overflow-y-auto phone-scroll-dark px-3 py-4 space-y-5"
        >
          {GROUPS.map((group) => (
            <div key={group} className="space-y-1">
              <p className="px-2.5 text-[10.5px] font-semibold text-slate-400 tracking-[0.06em]">
                {group}
              </p>
              {SCREEN_DIRECTORY.filter((s) => s.group === group).map((meta) => {
                const active = meta.id === activeScreen;
                const enabled = allowedForScreen(meta);
                return (
                  <button
                    key={meta.id}
                    type="button"
                    disabled={!enabled}
                    onClick={() => navigate(meta.id)}
                    className={`w-full px-2.5 py-2 rounded-lg flex items-center gap-2.5 text-left transition-colors ${
                      active
                        ? 'bg-[#154090]/35 text-white ring-1 ring-[#D8B45B]/45'
                        : enabled
                        ? 'text-slate-300 hover:bg-white/5 hover:text-white'
                        : 'text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    <span
                      className={`w-5 text-[10.5px] font-mono tabular-nums shrink-0 ${
                        active ? 'text-[#EAD08B] font-semibold' : 'text-slate-500'
                      }`}
                    >
                      {String(meta.index).padStart(2, '0')}
                    </span>
                    <span className="text-[12.5px] font-medium truncate flex-1">
                      {meta.title}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2 text-[11.5px]">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Session role</span>
            <span className="font-semibold text-[#EAD08B] flex items-center gap-1">
              {role === 'admin' ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : role === 'employee' ? (
                <UserCheck className="w-3.5 h-3.5" />
              ) : null}
              <span>
                {!user
                  ? 'Signed out'
                  : role === 'admin'
                  ? 'Admin'
                  : role === 'employee'
                  ? 'Employee'
                  : 'Pending'}
              </span>
            </span>
          </div>
          <p className="text-[10.5px] font-mono text-slate-500 truncate">
            {FIREBASE_META.projectId}
          </p>
        </div>
      </aside>

      {/* Center Interactive Android Viewport Stage */}
      <main className="flex-1 flex flex-col items-center justify-center md:px-6 md:py-5 min-w-0 relative bg-[radial-gradient(ellipse_at_top,#122B56_0%,#071226_65%)]">
        {user && (role === 'admin' || role === 'employee') ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            aria-label="Open navigation drawer"
            className="md:hidden fixed bottom-[86px] right-3 z-40 h-9 px-3 rounded-full bg-[#0B1B36]/95 text-[#EAD08B] border border-[#D8B45B]/45 shadow-lg text-[11px] font-semibold flex items-center gap-1.5 backdrop-blur-sm"
          >
            <Menu className="w-3.5 h-3.5" />
            <span>Menu</span>
          </button>
        ) : null}

        <div className="w-full h-screen md:w-[404px] md:h-[min(832px,calc(100vh-44px))] md:rounded-[38px] md:p-[10px] md:bg-[#0B1424] md:ring-1 md:ring-white/15 md:shadow-[0_28px_80px_rgba(0,0,0,0.55)] flex flex-col">
          <div className="relative flex-1 w-full h-full md:rounded-[29px] overflow-hidden bg-[#F3F5F9] flex flex-col">
            {/* Android Status Bar (desktop preview frame) */}
            <div
              className={`hidden md:flex shrink-0 h-7 px-5 items-center justify-between text-[11px] font-semibold select-none ${
                activeMeta.darkStatusBar || (user && role === 'pending')
                  ? activeScreen === 'employee_dashboard'
                    ? 'bg-[#154090] text-white/95'
                    : activeScreen === 'splash'
                    ? 'bg-[#061021] text-white/90'
                    : 'bg-[#0B1B36] text-white/95'
                  : 'bg-white text-slate-800 border-b border-slate-100/70'
              }`}
            >
              <span className="font-mono tabular-nums">9:41</span>
              <span className="w-16 h-3.5 rounded-full bg-black/85" aria-hidden="true" />
              <span className="flex items-center gap-1.5">
                <Signal className="w-3 h-3" />
                <Wifi className="w-3 h-3" />
                <BatteryFull className="w-3.5 h-3.5" />
              </span>
            </div>

            {dataError ? (
              <div className="shrink-0 bg-rose-50 border-b border-rose-200 px-3.5 py-2 text-[11.5px] text-rose-800">
                {dataError}
              </div>
            ) : null}

            {!firestoreReachable ? (
              <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-3.5 py-2 text-[11.5px] text-amber-900">
                Firestore appears offline. Check your connection or Firebase config.
              </div>
            ) : null}

            <div className="flex-1 min-h-0 relative">{renderScreen()}</div>

            {user && (role === 'admin' || role === 'employee') && activeMeta.hasBottomNav && !isAuthScreen ? (
              <MobileBottomNav
                activeScreen={activeScreen}
                role={role}
                onNavigate={navigate}
              />
            ) : null}

            <InlineToast message={toast} onDismiss={() => setToast(null)} />

            <div
              className={`hidden md:flex shrink-0 h-4 items-center justify-center ${
                activeScreen === 'splash' && !user ? 'bg-[#061021]' : 'bg-white'
              }`}
            >
              <span
                className={`w-28 h-1 rounded-full ${
                  activeScreen === 'splash' && !user ? 'bg-white/30' : 'bg-slate-300'
                }`}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Desktop Right Info Panel */}
      <aside className="hidden xl:flex w-[300px] shrink-0 flex-col bg-[#061021] border-l border-white/10 h-screen sticky top-0 px-6 py-6 justify-between">
        <div className="space-y-6">
          <div>
            <p className="text-[11px] font-mono tabular-nums text-[#EAD08B]">
              Phase 7 · WhatsApp &amp; SMS Alerts
            </p>
            <h2 className="mt-1.5 text-[20px] font-bold tracking-[-0.02em] text-white">
              {user && role === 'pending' ? 'Pending Approval' : activeMeta.title}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-slate-300">
              {activeMeta.description}
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-white/10 text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Access</span>
              <span className="font-semibold text-white">{activeMeta.access}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Stock units</span>
              <span className="font-mono font-semibold text-[#EAD08B]">KG · BOX only</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Backend rules</span>
              <span className="font-semibold text-slate-200">firestore.rules</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#0B1B36] border border-white/10 p-3.5 text-[11.5px] leading-relaxed text-slate-300 space-y-1.5">
            <p className="font-semibold text-[#EAD08B] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              <span>Security Setup Checklist</span>
            </p>
            <p>1. Enable Phone Auth in Firebase Console → Authentication → Sign-in method.</p>
            <p>2. Add your preview domain under Authorized domains.</p>
            <p>3. Assign your UID in <code className="font-mono text-[10.5px]">admins/{'{uid}'}</code> for Admin access.</p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && user && (role === 'admin' || role === 'employee') ? (
        <div className="md:hidden fixed inset-0 z-50 bg-[#061021]/80 backdrop-blur-sm flex flex-col justify-end">
          <div className="bg-[#0B1B36] text-white rounded-t-3xl max-h-[82vh] flex flex-col border-t border-white/15">
            <div className="px-5 py-4 flex items-center justify-between border-b border-white/10">
              <div>
                <h2 className="text-[15px] font-bold">SNF Modules</h2>
                <p className="text-[11px] text-[#EAD08B]">
                  {role === 'admin' ? 'Admin access' : 'Employee access'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close drawer"
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-1.5">
              {SCREEN_DIRECTORY.filter(allowedForScreen).map((meta) => (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => navigate(meta.id)}
                  className={`w-full px-3.5 py-3 rounded-xl flex items-center justify-between text-left ${
                    meta.id === activeScreen
                      ? 'bg-[#D8B45B] text-[#061021] font-bold'
                      : 'bg-white/5 text-white'
                  }`}
                >
                  <span className="text-[13px]">{meta.title}</span>
                  <span className="text-[11px] opacity-80">{meta.access}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
