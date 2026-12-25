import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  ConfirmationResult,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  User,
} from 'firebase/auth';
import { auth, testFirestoreConnection } from '../lib/firebase';
import { formatAuthError } from '../lib/firestoreError';
import { ensureUserProfile, resolveUserRole } from '../lib/snfService';
import type { StockUnit } from '../types/snf';

export type VerifiedRole = 'admin' | 'employee' | 'pending' | null;

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  role: VerifiedRole;
  displayName: string;
  defaultUnit: StockUnit;
  compactReceipts: boolean;
  firestoreReachable: boolean;
  pendingOtp: boolean;
  sendOtp: (e164Phone: string, containerId: string) => Promise<void>;
  verifyOtp: (code: string) => Promise<VerifiedRole>;
  refreshRole: () => Promise<VerifiedRole>;
  logout: () => Promise<void>;
  clearPendingOtp: () => void;
  setLocalPrefs: (next: { displayName: string; defaultUnit: StockUnit; compactReceipts: boolean }) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [role, setRole] = useState<VerifiedRole>(null);
  const [displayName, setDisplayName] = useState('SNF Staff');
  const [defaultUnit, setDefaultUnit] = useState<StockUnit>('KG');
  const [compactReceipts, setCompactReceipts] = useState(true);
  const [firestoreReachable, setFirestoreReachable] = useState(true);
  const [pendingOtp, setPendingOtp] = useState(false);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    void testFirestoreConnection().then((res) => {
      setFirestoreReachable(!res.offline);
    });
  }, []);

  const hydrateUser = async (current: User): Promise<VerifiedRole> => {
    const resolved = await resolveUserRole(current.uid);
    setRole(resolved);
    try {
      const profile = await ensureUserProfile(
        current.uid,
        current.phoneNumber,
        current.displayName || (resolved === 'admin' ? 'SNF Admin' : 'SNF Staff')
      );
      setDisplayName(profile.displayName);
      setDefaultUnit(profile.defaultUnit);
      setCompactReceipts(profile.compactReceipts);
    } catch {
      // Profile write might fail while offline; keep session usable
    }
    return resolved;
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (current) => {
      setUser(current);
      if (current) {
        await hydrateUser(current);
      } else {
        setRole(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const sendOtp = async (e164Phone: string, containerId: string) => {
    try {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
      const verifier = new RecaptchaVerifier(auth, containerId, {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, e164Phone, verifier);
      confirmationRef.current = result;
      setPendingOtp(true);
    } catch (error) {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
      throw new Error(formatAuthError(error));
    }
  };

  const verifyOtp = async (code: string): Promise<VerifiedRole> => {
    if (!confirmationRef.current) {
      throw new Error('OTP session expired. Please request a new verification code.');
    }
    try {
      const cred = await confirmationRef.current.confirm(code);
      confirmationRef.current = null;
      setPendingOtp(false);
      return await hydrateUser(cred.user);
    } catch (error) {
      throw new Error(formatAuthError(error));
    }
  };

  const refreshRole = async (): Promise<VerifiedRole> => {
    if (!auth.currentUser) return null;
    return await hydrateUser(auth.currentUser);
  };

  const logout = async () => {
    confirmationRef.current = null;
    setPendingOtp(false);
    await signOut(auth);
    setRole(null);
  };

  const clearPendingOtp = () => {
    confirmationRef.current = null;
    setPendingOtp(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        role,
        displayName,
        defaultUnit,
        compactReceipts,
        firestoreReachable,
        pendingOtp,
        sendOtp,
        verifyOtp,
        refreshRole,
        logout,
        clearPendingOtp,
        setLocalPrefs: (next) => {
          setDisplayName(next.displayName);
          setDefaultUnit(next.defaultUnit);
          setCompactReceipts(next.compactReceipts);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
