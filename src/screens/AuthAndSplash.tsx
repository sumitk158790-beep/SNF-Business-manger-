import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Delete,
  Loader2,
  Lock,
  LogOut,
  Phone,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { BRAND_ASSETS, BRAND_INFO } from '../data/mockData';
import type { ScreenId } from '../types/snf';
import { BrandEmblem } from '../components/common/PhoneUI';
import { useAuth } from '../context/AuthContext';

export function SplashScreen({
  onNavigate,
}: {
  onNavigate: (screen: ScreenId) => void;
}) {
  const { user, role, authReady } = useAuth();

  const handleContinue = () => {
    if (user && role === 'admin') {
      onNavigate('admin_dashboard');
    } else if (user && role === 'employee') {
      onNavigate('employee_dashboard');
    } else {
      onNavigate('login');
    }
  };

  return (
    <div className="relative h-full w-full flex flex-col justify-between overflow-hidden bg-[#061021] text-white">
      <img
        src={BRAND_ASSETS.splashBackdrop}
        alt="Calm coastal harbor at dusk"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-75"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#061021]/85 via-[#081730]/65 to-[#061021]/95" />

      <div className="relative z-10 px-6 pt-10 flex flex-col items-center text-center mt-6">
        <BrandEmblem size={88} className="rounded-2xl shadow-2xl ring-[#D8B45B]/55" />
        <p className="mt-7 text-[11px] font-semibold tracking-[0.26em] text-[#EAD08B]">
          SUGA NATIONAL FISH
        </p>
        <h1 className="mt-2.5 text-[28px] font-extrabold tracking-[-0.025em] leading-[1.15] text-white">
          SNF Business Manager
        </h1>
        <p className="mt-3 text-[13.5px] leading-relaxed text-slate-300 max-w-[260px]">
          Wholesale trading desk for stock, billing, buyer ledgers, and daily dispatch.
        </p>
      </div>

      <div className="relative z-10 px-6 pb-10 space-y-4">
        <div className="h-[1px] bg-gradient-to-r from-transparent via-[#D8B45B]/45 to-transparent" />
        <div className="flex items-center justify-center gap-3 text-[11.5px] text-slate-300">
          <span>Units: KG & BOX</span>
          <span aria-hidden="true" className="text-[#D8B45B]">·</span>
          <span>Phone Auth</span>
          <span aria-hidden="true" className="text-[#D8B45B]">·</span>
          <span>Cloud Firestore</span>
        </div>
        <button
          type="button"
          disabled={!authReady}
          onClick={handleContinue}
          className="w-full h-12 rounded-xl bg-gradient-to-r from-[#C69D3F] via-[#D8B45B] to-[#C69D3F] text-[#061021] font-bold text-[14px] flex items-center justify-center gap-2 shadow-lg shadow-[#061021]/50 active:scale-[0.98] transition-transform disabled:opacity-60"
        >
          {!authReady ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Checking session...</span>
            </>
          ) : (
            <>
              <span>{user ? 'Open Workspace' : 'Sign In with Mobile'}</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function LoginScreen({
  phoneNumber,
  onPhoneChange,
  onNavigate,
  onOtpSent,
}: {
  phoneNumber: string;
  onPhoneChange: (phone: string) => void;
  onNavigate: (screen: ScreenId) => void;
  onOtpSent: (e164: string) => void;
}) {
  const { sendOtp } = useAuth();
  const [countryCode, setCountryCode] = useState('+91');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phoneNumber.replace(/\D/g, '');
    const cc = countryCode.startsWith('+') ? countryCode.trim() : `+${countryCode.trim()}`;
    if (!/^\+\d{1,4}$/.test(cc)) {
      setError('Enter a valid country code (e.g., +91).');
      return;
    }
    if (digits.length < 8 || digits.length > 15) {
      setError('Enter a valid mobile number (10 digits for India).');
      return;
    }
    const e164 = `${cc}${digits}`;
    setError('');
    setSubmitting(true);
    try {
      await sendOtp(e164, 'snf-recaptcha-container');
      onOtpSent(e164);
      onNavigate('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#F3F5F9] overflow-y-auto phone-scroll">
      <div className="bg-[#0B1B36] text-white px-5 pt-4 pb-8 rounded-b-[28px] shadow-md">
        <button
          type="button"
          onClick={() => onNavigate('splash')}
          aria-label="Back to splash"
          className="w-10 h-10 -ml-2 rounded-xl flex items-center justify-center text-white/85 hover:bg-white/10"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="mt-4 flex items-center gap-3.5">
          <BrandEmblem size={52} />
          <div>
            <p className="text-[10.5px] font-semibold tracking-[0.2em] text-[#EAD08B]">
              {BRAND_INFO.fullName}
            </p>
            <h1 className="text-[22px] font-bold tracking-[-0.02em] leading-tight mt-0.5">
              Mobile Sign In
            </h1>
          </div>
        </div>
        <p className="mt-3 text-[13px] text-slate-300 leading-relaxed">
          Sign in with Firebase Phone Authentication. Your role is verified from Cloud Firestore after login.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 px-5 pt-6 pb-8 flex flex-col justify-between gap-6">
        <div className="space-y-5">
          <div>
            <label
              htmlFor="snf-mobile-input"
              className="block text-[12px] font-semibold text-slate-700 mb-2"
            >
              Registered Mobile Number
            </label>
            <div className="h-[52px] rounded-xl bg-white border border-slate-300 focus-within:border-[#154090] focus-within:ring-2 focus-within:ring-[#154090]/15 flex items-center px-3 gap-2.5 transition-shadow">
              <Phone className="w-4 h-4 text-[#C69D3F] shrink-0" />
              <input
                type="text"
                aria-label="Country code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.replace(/[^+\d]/g, '').slice(0, 5))}
                className="w-12 h-full bg-transparent outline-none text-[14px] font-mono font-semibold text-[#0B1B36] border-r border-slate-200 pr-2 shrink-0"
              />
              <input
                id="snf-mobile-input"
                type="tel"
                inputMode="numeric"
                maxLength={15}
                value={phoneNumber}
                onChange={(e) => {
                  setError('');
                  onPhoneChange(e.target.value.replace(/\D/g, ''));
                }}
                placeholder="9842055108"
                className="w-full h-full bg-transparent outline-none text-[15px] font-mono tabular-nums text-slate-900 placeholder:text-slate-400"
              />
            </div>
            {error ? (
              <div className="mt-2.5 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 flex items-start gap-2 text-[12px] text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-snug">{error}</span>
              </div>
            ) : null}
          </div>

          <div className="rounded-xl bg-[#EEF3FB] border border-[#154090]/15 px-3.5 py-3 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-[#154090] mt-0.5 shrink-0" />
            <p className="text-[11.5px] leading-relaxed text-[#183666]">
              Requires <strong>Phone</strong> enabled in Firebase Console → Authentication → Sign-in method, and this domain added to Authorized domains.
            </p>
          </div>

          <div id="snf-recaptcha-container" />
        </div>

        <div className="space-y-3">
          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-xl bg-[#0B1B36] hover:bg-[#11274B] text-white font-semibold text-[14px] flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all disabled:opacity-65"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-[#EAD08B]" />
                <span>Sending OTP...</span>
              </>
            ) : (
              <>
                <span>Send Verification Code</span>
                <ArrowRight className="w-4 h-4 text-[#EAD08B]" />
              </>
            )}
          </button>
          <p className="text-center text-[11px] text-slate-500">
            Authorized staff accounts only · {BRAND_INFO.fullName}
          </p>
        </div>
      </form>
    </div>
  );
}

export function OtpScreen({
  e164Phone,
  onNavigate,
  onShowToast,
}: {
  e164Phone: string;
  onNavigate: (screen: ScreenId) => void;
  onShowToast: (msg: string) => void;
}) {
  const { verifyOtp, sendOtp, clearPendingOtp } = useAuth();
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(30);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const activeIndex = digits.findIndex((d) => d === '');
  const code = digits.join('');

  const pressKey = (key: string) => {
    setError('');
    if (key === 'del') {
      const next = [...digits];
      for (let i = next.length - 1; i >= 0; i--) {
        if (next[i] !== '') {
          next[i] = '';
          break;
        }
      }
      setDigits(next);
      return;
    }
    const idx = digits.findIndex((d) => d === '');
    if (idx === -1) return;
    const next = [...digits];
    next[idx] = key;
    setDigits(next);
  };

  const handleVerify = async () => {
    if (code.length !== 6) {
      setError('Enter all 6 digits from your SMS verification code.');
      return;
    }
    setError('');
    setVerifying(true);
    try {
      const resolved = await verifyOtp(code);
      if (resolved === 'admin') {
        onShowToast('Signed in as Admin.');
        onNavigate('admin_dashboard');
      } else if (resolved === 'employee') {
        onShowToast('Signed in as Employee.');
        onNavigate('employee_dashboard');
      } else {
        onShowToast('Mobile verified. Waiting for Admin role assignment.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!e164Phone || cooldown > 0) return;
    setError('');
    setResending(true);
    try {
      await sendOtp(e164Phone, 'snf-otp-recaptcha');
      setDigits(['', '', '', '', '', '']);
      setCooldown(30);
      onShowToast('New OTP sent via Firebase Auth.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend OTP.');
    } finally {
      setResending(false);
    }
  };

  const keypad = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'];

  return (
    <div className="h-full w-full flex flex-col bg-[#F3F5F9]">
      <div className="bg-[#0B1B36] text-white px-5 pt-4 pb-6 rounded-b-[28px]">
        <button
          type="button"
          onClick={() => {
            clearPendingOtp();
            onNavigate('login');
          }}
          aria-label="Back to login"
          className="w-10 h-10 -ml-2 rounded-xl flex items-center justify-center text-white/85 hover:bg-white/10"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="mt-3 text-[22px] font-bold tracking-[-0.02em]">Verify OTP</h1>
        <p className="mt-1.5 text-[13px] text-slate-300">
          Enter the 6-digit SMS code sent to{' '}
          <span className="font-mono tabular-nums text-[#EAD08B]">{e164Phone || 'your number'}</span>
        </p>
      </div>

      <div className="flex-1 px-5 pt-6 pb-3 flex flex-col justify-between">
        <div>
          <div className="grid grid-cols-6 gap-2.5">
            {digits.map((digit, i) => {
              const isFocused = i === activeIndex || (activeIndex === -1 && i === 5);
              return (
                <div
                  key={i}
                  className={`h-14 rounded-xl bg-white flex items-center justify-center font-mono text-[22px] font-semibold tabular-nums transition-all ${
                    isFocused
                      ? 'border-2 border-[#154090] text-[#0B1B36] shadow-sm'
                      : digit
                      ? 'border border-[#C69D3F] text-[#0B1B36]'
                      : 'border border-slate-300 text-slate-400'
                  }`}
                >
                  {digit || '·'}
                </div>
              );
            })}
          </div>

          {error ? (
            <div className="mt-3 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 flex items-start gap-2 text-[12px] text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-snug">{error}</span>
            </div>
          ) : null}

          <div className="mt-4 flex items-center justify-between text-[12px]">
            <span className="text-slate-500">
              {cooldown > 0 ? `Resend in 00:${String(cooldown).padStart(2, '0')}` : 'Didn’t receive it?'}
            </span>
            <button
              type="button"
              disabled={cooldown > 0 || resending || !e164Phone}
              onClick={handleResend}
              className="font-semibold text-[#154090] hover:text-[#0B1B36] disabled:text-slate-400"
            >
              {resending ? 'Sending...' : 'Resend OTP'}
            </button>
          </div>

          <div id="snf-otp-recaptcha" />

          <button
            type="button"
            disabled={verifying || code.length !== 6}
            onClick={handleVerify}
            className="mt-5 w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] disabled:opacity-50"
          >
            {verifying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <span>Verify & Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-3 pb-2">
          {keypad.map((key) => {
            if (key === 'clr') {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setError('');
                    setDigits(['', '', '', '', '', '']);
                  }}
                  className="h-12 rounded-xl text-[12px] font-semibold text-[#154090] hover:bg-slate-200/70 transition-colors"
                >
                  Clear
                </button>
              );
            }
            if (key === 'del') {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => pressKey('del')}
                  aria-label="Delete digit"
                  className="h-12 rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-200/70 transition-colors"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => pressKey(key)}
                className="h-12 rounded-xl bg-white border border-slate-200/80 text-[18px] font-semibold font-mono tabular-nums text-[#0B1B36] hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                {key}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PendingApprovalScreen({
  onShowToast,
}: {
  onShowToast: (msg: string) => void;
}) {
  const { user, refreshRole, logout } = useAuth();
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!user?.uid) return;
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopied(true);
      onShowToast('Firebase UID copied.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onShowToast('Copy the UID shown below manually.');
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    try {
      const next = await refreshRole();
      if (next === 'pending') {
        onShowToast('Still awaiting role assignment in Firestore.');
      } else if (next) {
        onShowToast(`Access granted: ${next.toUpperCase()}.`);
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="h-full w-full flex flex-col bg-[#F3F5F9]">
      <div className="bg-[#0B1B36] text-white px-5 pt-8 pb-7 rounded-b-[28px] text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#D8B45B]/15 text-[#EAD08B] flex items-center justify-center mx-auto ring-1 ring-[#D8B45B]/40">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h1 className="mt-4 text-[21px] font-bold tracking-[-0.02em]">
          Role Assignment Required
        </h1>
        <p className="mt-1.5 text-[12.5px] text-slate-300 leading-relaxed">
          Your mobile number is verified, but no Admin or Employee role has been assigned to your account yet.
        </p>
      </div>

      <div className="flex-1 px-5 py-6 overflow-y-auto phone-scroll space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 space-y-2">
          <p className="text-[11px] font-semibold text-slate-500">Signed-in Number</p>
          <p className="text-[14px] font-mono font-bold text-[#0B1B36]">
            {user?.phoneNumber || 'Not available'}
          </p>
          <p className="pt-2 text-[11px] font-semibold text-slate-500">Your Firebase UID</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-[11px] font-mono bg-slate-100 rounded-lg px-2.5 py-2 text-[#0B1B36] break-all">
              {user?.uid || '—'}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy UID"
              className="w-10 h-10 rounded-lg bg-[#EEF3FB] text-[#154090] flex items-center justify-center shrink-0"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="bg-[#EEF3FB] border border-[#154090]/15 rounded-2xl p-4 text-[12px] text-[#183666] leading-relaxed space-y-1.5">
          <p className="font-bold text-[#0B1B36]">How to assign access securely:</p>
          <p>1. Open Firebase Console → Cloud Firestore.</p>
          <p>
            2. To grant <strong>Admin</strong>, create document{' '}
            <code className="font-mono text-[11px]">admins/{'{uid}'}</code> (any note field).
          </p>
          <p>
            3. To grant <strong>Employee</strong>, create document{' '}
            <code className="font-mono text-[11px]">employees/{'{uid}'}</code> with{' '}
            <code className="font-mono text-[11px]">active: true</code>.
          </p>
        </div>

        <button
          type="button"
          disabled={checking}
          onClick={handleRefresh}
          className="w-full h-12 rounded-xl bg-[#0B1B36] text-[#EAD08B] font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {checking ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          <span>Check Access Again</span>
        </button>

        <button
          type="button"
          onClick={() => void logout()}
          className="w-full h-11 rounded-xl bg-white border border-rose-200 text-rose-700 font-semibold text-[13.5px] flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );
}
