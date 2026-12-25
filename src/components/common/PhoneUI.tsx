import React from 'react';
import {
  ArrowLeft,
  BarChart3,
  FilePlus2,
  Home,
  LayoutGrid,
  Package,
  User,
  Users,
  X,
} from 'lucide-react';
import { BRAND_ASSETS } from '../../data/mockData';
import type { ScreenId, UserRole } from '../../types/snf';

export function BrandEmblem({
  size = 44,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 overflow-hidden rounded-xl bg-[#081730] ring-1 ring-[#D8B45B]/35 flex items-center justify-center ${className}`}
    >
      <span
        aria-hidden="true"
        className="text-[11px] font-extrabold tracking-wider text-[#EAD08B] select-none"
      >
        SNF
      </span>
      <img
        src={BRAND_ASSETS.emblem}
        alt="Suga National Fish emblem"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.display = 'none';
        }}
      />
    </div>
  );
}

/**
 * Renders the Admin-uploaded Company Logo for bills, previews, and printed invoices.
 * When no logo is uploaded, displays an explicit temporary placeholder (never a fake logo).
 */
export function InvoiceLogoMark({
  logoDataUrl,
  companyName,
  size = 48,
  tone = 'dark',
}: {
  logoDataUrl?: string;
  companyName: string;
  size?: number;
  tone?: 'dark' | 'light';
}) {
  const hasLogo = Boolean(logoDataUrl && logoDataUrl.trim().startsWith('data:image/'));
  if (hasLogo) {
    return (
      <div
        style={{ width: size, height: size }}
        className="shrink-0 rounded-xl bg-white ring-2 ring-[#D8B45B]/80 p-1 flex items-center justify-center overflow-hidden shadow-sm"
      >
        <img
          src={logoDataUrl}
          alt={`${companyName} logo`}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-xl border-[1.5px] border-dashed flex flex-col items-center justify-center text-center leading-[1.05] select-none px-1 ${
        tone === 'dark'
          ? 'bg-[#11274B] border-[#D8B45B]/80 text-[#EAD08B]'
          : 'bg-slate-50 border-slate-400 text-slate-600'
      }`}
    >
      <span className="text-[7.5px] font-bold tracking-wider uppercase">No Logo</span>
      <span className="text-[6.5px] opacity-80 uppercase mt-0.5">Temp</span>
    </div>
  );
}

export function MobileAppBar({
  title,
  subtitle,
  onBack,
  rightAction,
  tone = 'light',
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  tone?: 'light' | 'navy';
}) {
  const isNavy = tone === 'navy';
  return (
    <div
      className={`shrink-0 px-3 py-2.5 flex items-center gap-2 min-h-[56px] ${
        isNavy
          ? 'bg-[#0B1B36] text-white border-b border-white/10'
          : 'bg-white text-slate-900 border-b border-slate-200/80'
      }`}
    >
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center transition-colors ${
            isNavy
              ? 'text-white/90 hover:bg-white/10 active:bg-white/15'
              : 'text-slate-700 hover:bg-slate-100 active:bg-slate-200'
          }`}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      ) : (
        <div className="w-1.5 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <h1 className="text-[16px] font-bold leading-tight truncate tracking-[-0.01em]">
          {title}
        </h1>
        {subtitle ? (
          <p
            className={`text-[11px] truncate mt-0.5 ${
              isNavy ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            {subtitle}
          </p>
        ) : null}
      </div>
      {rightAction ? <div className="shrink-0 flex items-center">{rightAction}</div> : null}
    </div>
  );
}

export function MobileBottomNav({
  activeScreen,
  role,
  onNavigate,
}: {
  activeScreen: ScreenId;
  role: UserRole;
  onNavigate: (screen: ScreenId) => void;
}) {
  const homeScreen: ScreenId = role === 'admin' ? 'admin_dashboard' : 'employee_dashboard';

  const items: { id: ScreenId; label: string; icon: React.ComponentType<{ className?: string }> }[] =
    role === 'admin'
      ? [
          { id: homeScreen, label: 'Home', icon: Home },
          { id: 'stock', label: 'Stock', icon: Package },
          { id: 'create_bill', label: 'Bill', icon: FilePlus2 },
          { id: 'reports', label: 'Reports', icon: BarChart3 },
          { id: 'profile', label: 'Profile', icon: User },
        ]
      : [
          { id: homeScreen, label: 'Desk', icon: LayoutGrid },
          { id: 'create_bill', label: 'Bill', icon: FilePlus2 },
          { id: 'customers', label: 'Buyers', icon: Users },
          { id: 'stock', label: 'Stock', icon: Package },
          { id: 'profile', label: 'Profile', icon: User },
        ];

  return (
    <nav
      aria-label="Primary app navigation"
      className="shrink-0 bg-white border-t border-slate-200/90 px-1.5 pt-1.5 pb-2 grid grid-cols-5 gap-0.5"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeScreen === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className="min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors active:scale-[0.97]"
          >
            <span
              className={`w-9 h-6 rounded-full flex items-center justify-center transition-colors ${
                isActive ? 'bg-[#0B1B36] text-[#EAD08B]' : 'text-slate-500'
              }`}
            >
              <Icon className="w-[17px] h-[17px]" />
            </span>
            <span
              className={`text-[10.5px] mt-0.5 whitespace-nowrap leading-none ${
                isActive ? 'font-bold text-[#0B1B36]' : 'font-medium text-slate-500'
              }`}
            >
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

export function PhaseOneNote({ text }: { text: string }) {
  return (
    <div className="px-3.5 py-2.5 rounded-xl bg-[#EEF3FB] border border-[#173F8A]/12 text-[11.5px] leading-relaxed text-[#183666]">
      <span className="font-semibold text-[#0B1B36]">UI preview note: </span>
      {text}
    </div>
  );
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end bg-[#061021]/60 backdrop-blur-[2px]">
      <div className="bg-white rounded-t-3xl max-h-[86%] flex flex-col shadow-2xl">
        <div className="pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-300" />
        </div>
        <div className="px-5 py-2.5 flex items-center justify-between border-b border-slate-100">
          <h3 className="text-[15px] font-bold text-[#0B1B36]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sheet"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto phone-scroll">{children}</div>
      </div>
    </div>
  );
}

export function InlineToast({ message, onDismiss }: { message: string | null; onDismiss: () => void }) {
  if (!message) return null;
  return (
    <div className="absolute bottom-[74px] left-3 right-3 z-40">
      <div className="bg-[#0B1B36] text-white text-[12.5px] font-medium px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-3 border border-[#D8B45B]/30">
        <span className="leading-snug">{message}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="text-[#EAD08B] text-[11.5px] font-semibold whitespace-nowrap shrink-0"
        >
          OK
        </button>
      </div>
    </div>
  );
}

export function SectionTitle({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-[13px] font-bold text-[#0B1B36] tracking-[-0.01em]">{title}</h2>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="text-[12px] font-semibold text-[#154090] hover:text-[#0B1B36] whitespace-nowrap shrink-0 py-1"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
