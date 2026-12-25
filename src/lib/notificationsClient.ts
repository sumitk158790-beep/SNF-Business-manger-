import { auth } from './firebase';
import type {
  NotificationChannel,
  NotificationEventType,
  NotificationStatus,
} from '../types/snf';

export interface NotificationProviderStatus {
  whatsappConfigured: boolean;
  smsConfigured: boolean;
  whatsappProvider: string;
  smsProvider: string;
}

export interface SendNotificationResult {
  ok: boolean;
  configured?: boolean;
  status: NotificationStatus;
  provider?: string;
  providerMessageId?: string;
  error?: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Sign in first to check or send notifications.');
  }
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchProviderStatus(): Promise<NotificationProviderStatus | null> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/notifications/status', { headers });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<NotificationProviderStatus> & { ok?: boolean };
    if (!data.ok) return null;
    return {
      whatsappConfigured: Boolean(data.whatsappConfigured),
      smsConfigured: Boolean(data.smsConfigured),
      whatsappProvider: data.whatsappProvider || 'Meta WhatsApp Business Cloud API',
      smsProvider: data.smsProvider || 'Twilio SMS API',
    };
  } catch {
    return null;
  }
}

export async function sendViaProvider(input: {
  channel: NotificationChannel;
  eventType: NotificationEventType;
  recipientPhone: string;
  message: string;
  consentConfirmed: boolean;
}): Promise<SendNotificationResult> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/notifications/send', {
      method: 'POST',
      headers,
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<SendNotificationResult>;
    return {
      ok: Boolean(data.ok),
      configured: data.configured,
      status: data.status || (res.ok ? 'accepted_by_provider' : 'failed'),
      provider: data.provider,
      providerMessageId: data.providerMessageId,
      error: data.error,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'failed',
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach the notification server proxy.',
    };
  }
}
