import { auth } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Phone Authentication is not enabled yet. Enable Phone under Firebase Console → Authentication → Sign-in method.';
    case 'auth/unauthorized-domain':
      return 'This preview domain is not authorized yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/invalid-phone-number':
      return 'Enter a valid mobile number including country code (for example +919842055108).';
    case 'auth/invalid-verification-code':
      return 'The 6-digit OTP code is incorrect. Please check and try again.';
    case 'auth/code-expired':
      return 'This OTP has expired. Request a new verification code.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/quota-exceeded':
      return 'SMS verification quota reached for this Firebase project.';
    case 'auth/captcha-check-failed':
      return 'Security verification failed. Refresh and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and retry.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Unable to complete authentication. Please try again.';
  }
}

export function formatReadableFirestoreError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'Permission denied by Firestore Security Rules for your current role.';
  }
  if (raw.toLowerCase().includes('quota exceeded')) {
    return 'Firestore daily free-tier quota exceeded. Quota resets midnight Pacific.';
  }
  if (raw.toLowerCase().includes('offline')) {
    return 'Unable to reach Cloud Firestore. Check your internet connection.';
  }
  return 'Could not sync with Firestore. Please try again.';
}
