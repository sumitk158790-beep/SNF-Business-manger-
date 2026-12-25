import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_CHANNELS = new Set(['whatsapp', 'sms']);
const ALLOWED_EVENTS = new Set([
  'invoice_share',
  'order_confirmation',
  'order_status',
  'payment_reminder',
  'payment_confirmation',
]);

function readFirebasePublicApiKey(): string {
  if (process.env.FIREBASE_WEB_API_KEY) return process.env.FIREBASE_WEB_API_KEY;
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { apiKey?: string };
    return typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  } catch {
    return '';
  }
}

const FIREBASE_PUBLIC_API_KEY = readFirebasePublicApiKey();

function getProviderConfigStatus() {
  const whatsappConfigured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  );
  const smsConfigured = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim()
  );
  return {
    whatsappConfigured,
    smsConfigured,
    whatsappProvider: 'Meta WhatsApp Business Cloud API',
    smsProvider: 'Twilio SMS API',
  };
}

function normalizeE164(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const stripped = raw.replace(/[\s\-()]/g, '');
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

interface AuthedRequest extends Request {
  firebaseUid?: string;
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    res.status(401).json({ ok: false, error: 'Authentication token required.' });
    return;
  }
  const idToken = match[1].trim();
  if (!FIREBASE_PUBLIC_API_KEY) {
    res.status(503).json({ ok: false, error: 'Firebase auth verifier is not configured on server.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_PUBLIC_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!verifyRes.ok) {
      res.status(401).json({ ok: false, error: 'Invalid or expired Firebase session token.' });
      return;
    }
    const verifyData = (await verifyRes.json()) as { users?: Array<{ localId?: string }> };
    const uid = verifyData.users?.[0]?.localId;
    if (!uid) {
      res.status(401).json({ ok: false, error: 'Authenticated user could not be verified.' });
      return;
    }
    req.firebaseUid = uid;
    next();
  } catch {
    res.status(502).json({ ok: false, error: 'Unable to verify authentication token right now.' });
  }
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Returns boolean configuration status only — never exposes secret tokens or SIDs.
  app.get('/api/notifications/status', requireFirebaseAuth, (_req: AuthedRequest, res: Response) => {
    res.json({
      ok: true,
      ...getProviderConfigStatus(),
    });
  });

  // Server-side dispatch via official WhatsApp Business Cloud API or Twilio SMS API.
  // Never fakes delivery: requires real provider credentials + provider confirmation ID.
  app.post('/api/notifications/send', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const channel = typeof body.channel === 'string' ? body.channel : '';
    const eventType = typeof body.eventType === 'string' ? body.eventType : '';
    const consentConfirmed = body.consentConfirmed === true;
    const recipientPhone = normalizeE164(body.recipientPhone);
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!ALLOWED_CHANNELS.has(channel)) {
      res.status(400).json({ ok: false, status: 'failed', error: 'Invalid notification channel.' });
      return;
    }
    if (!ALLOWED_EVENTS.has(eventType)) {
      res.status(400).json({ ok: false, status: 'failed', error: 'Invalid notification event type.' });
      return;
    }
    if (!consentConfirmed) {
      res.status(400).json({
        ok: false,
        status: 'blocked_no_consent',
        error: 'Customer opt-in consent is required before sending automated messages.',
      });
      return;
    }
    if (!recipientPhone) {
      res.status(400).json({
        ok: false,
        status: 'failed',
        error: 'Recipient phone number must be a valid mobile number (E.164 or 10-digit Indian number).',
      });
      return;
    }
    if (message.length < 1 || message.length > 1000) {
      res.status(400).json({
        ok: false,
        status: 'failed',
        error: 'Message text must be between 1 and 1000 characters.',
      });
      return;
    }

    const status = getProviderConfigStatus();

    if (channel === 'whatsapp') {
      if (!status.whatsappConfigured) {
        res.status(503).json({
          ok: false,
          configured: false,
          status: 'not_configured',
          provider: status.whatsappProvider,
          error:
            'WhatsApp Business Cloud API credentials are not configured on the server. Use manual WhatsApp sharing instead.',
        });
        return;
      }

      const accessToken = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();

      try {
        const metaRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: recipientPhone.slice(1),
              type: 'text',
              text: { preview_url: false, body: message },
            }),
          }
        );

        const metaData = (await metaRes.json().catch(() => ({}))) as {
          messages?: Array<{ id?: string }>;
          error?: { message?: string };
        };
        const providerMessageId = metaData.messages?.[0]?.id;

        if (!metaRes.ok || !providerMessageId) {
          res.status(502).json({
            ok: false,
            configured: true,
            status: 'failed',
            provider: status.whatsappProvider,
            error: metaData.error?.message || 'WhatsApp provider did not confirm message acceptance.',
          });
          return;
        }

        res.json({
          ok: true,
          configured: true,
          status: 'accepted_by_provider',
          provider: status.whatsappProvider,
          providerMessageId,
        });
        return;
      } catch (err) {
        res.status(502).json({
          ok: false,
          configured: true,
          status: 'failed',
          provider: status.whatsappProvider,
          error: err instanceof Error ? err.message : 'Network error calling WhatsApp API.',
        });
        return;
      }
    }

    // SMS via Twilio SMS API
    if (!status.smsConfigured) {
      res.status(503).json({
        ok: false,
        configured: false,
        status: 'not_configured',
        provider: status.smsProvider,
        error:
          'Twilio SMS credentials are not configured on the server. Automated SMS cannot be sent until configured.',
      });
      return;
    }

    const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
    const authToken = process.env.TWILIO_AUTH_TOKEN!.trim();
    const fromNumber = process.env.TWILIO_FROM_NUMBER!.trim();

    try {
      const form = new URLSearchParams({
        To: recipientPhone,
        From: fromNumber,
        Body: message,
      });
      const authBasic = Buffer.from(`${sid}:${authToken}`, 'utf-8').toString('base64');
      const twilioRes = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );

      const twilioData = (await twilioRes.json().catch(() => ({}))) as {
        sid?: string;
        message?: string;
      };

      if (!twilioRes.ok || !twilioData.sid) {
        res.status(502).json({
          ok: false,
          configured: true,
          status: 'failed',
          provider: status.smsProvider,
          error: twilioData.message || 'SMS provider did not confirm message acceptance.',
        });
        return;
      }

      res.json({
        ok: true,
        configured: true,
        status: 'accepted_by_provider',
        provider: status.smsProvider,
        providerMessageId: twilioData.sid,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        configured: true,
        status: 'failed',
        provider: status.smsProvider,
        error: err instanceof Error ? err.message : 'Network error calling SMS provider.',
      });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SNF Business Manager server running on http://0.0.0.0:${port}`);
  });
}

// Start only when executed directly (allows automated import testing without binding port 3000).
const invokedAsMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (invokedAsMain) {
  void startServer();
}
