import crypto from 'node:crypto';

interface Req {
  method?: string;
  body?: unknown;
}

interface Res {
  status: (code: number) => Res;
  setHeader?: (k: string, v: string) => void;
  json: (payload: unknown) => void;
  end?: () => void;
}

function getSecret(): string {
  return process.env.AUTH_CODE_SECRET || process.env.STRIPE_SECRET_KEY || 'vela-studio-otp-hmac-v1';
}

function signChallenge(email: string, code: string, exp: number): string {
  const salt = crypto.randomBytes(8).toString('hex');
  const codeHash = crypto
    .createHash('sha256')
    .update(`${salt}:${email.toLowerCase()}:${code}:${getSecret()}`)
    .digest('hex');

  const payloadB64 = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), exp, salt, h: codeHash }),
    'utf8'
  ).toString('base64url');

  const sig = crypto.createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function renderEmailHtml(code: string, name: string, lang: 'de' | 'en'): string {
  const isDe = lang === 'de';
  return `
  <div style="background:#000000;color:#EDEDED;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:40px 24px;">
    <div style="max-width:460px;margin:0 auto;border:1px solid #262626;border-radius:14px;background:#0A0A0A;padding:32px;">
      <div style="font-size:13px;font-family:monospace;color:#888888;letter-spacing:0.12em;text-transform:uppercase;margin-bottom:16px;">
        VELA STUDIO · ACCOUNT
      </div>
      <h1 style="font-size:20px;margin:0 0 10px 0;color:#FFFFFF;">
        ${isDe ? `Hallo ${name || 'Creator'},` : `Hi ${name || 'Creator'},`}
      </h1>
      <p style="font-size:14px;line-height:1.6;color:#A1A1A1;margin:0 0 24px 0;">
        ${
          isDe
            ? 'gib diesen 6-stelligen Code in Vela Studio ein, um deine E-Mail-Adresse zu bestätigen (10 Minuten gültig):'
            : 'enter this 6-digit verification code in Vela Studio to confirm your email address (valid for 10 minutes):'
        }
      </p>
      <div style="background:#000000;border:1px solid #333333;border-radius:10px;padding:18px;text-align:center;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:0.28em;color:#FFFFFF;margin-bottom:24px;">
        ${code}
      </div>
      <p style="font-size:12px;color:#666666;margin:0;">
        ${
          isDe
            ? 'Falls du kein Konto bei Vela Studio erstellt hast, kannst du diese E-Mail ignorieren.'
            : 'If you did not request this code, you can safely ignore this email.'
        }
      </p>
    </div>
  </div>`;
}

export default async function handler(req: Req, res: Res) {
  res.setHeader?.('Access-Control-Allow-Origin', '*');
  res.setHeader?.('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end?.();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method not allowed' });
    return;
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    email?: string;
    name?: string;
    lang?: string;
  };

  const email = (body.email || '').trim().toLowerCase();
  const name = (body.name || email.split('@')[0] || 'Creator').trim().slice(0, 80);
  const lang: 'de' | 'en' = body.lang === 'en' ? 'en' : 'de';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ message: lang === 'de' ? 'Ungültige E-Mail-Adresse.' : 'Invalid email address.' });
    return;
  }

  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const challengeToken = signChallenge(email, code, expiresAt);
  const subject =
    lang === 'de' ? `Dein Vela Studio Code: ${code}` : `Your Vela Studio code: ${code}`;
  const html = renderEmailHtml(code, name, lang);

  // 1) Brevo (300 free emails/day to any recipient address)
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    try {
      const fromEmail = process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_FROM || 'noreply@vela.studio';
      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'Vela Studio', email: fromEmail },
          to: [{ email, name }],
          subject,
          htmlContent: html,
        }),
      });
      if (brevoRes.ok) {
        res.status(200).json({
          ok: true,
          delivered: true,
          provider: 'brevo',
          challengeToken,
          expiresAt,
        });
        return;
      }
      const errBody = await brevoRes.text().catch(() => '');
      console.error('Brevo email delivery error:', brevoRes.status, errBody);
    } catch (err) {
      console.error('Brevo fetch error:', err);
    }
  }

  // 2) Resend (free 3,000 emails/month)
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const from = process.env.EMAIL_FROM || 'Vela Studio <onboarding@resend.dev>';
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject,
          html,
        }),
      });
      if (resendRes.ok) {
        res.status(200).json({
          ok: true,
          delivered: true,
          provider: 'resend',
          challengeToken,
          expiresAt,
        });
        return;
      }
      const errBody = await resendRes.text().catch(() => '');
      console.error('Resend email delivery error:', resendRes.status, errBody);
    } catch (err) {
      console.error('Resend fetch error:', err);
    }
  }

  // 3) Sandbox fallback (when no free BREVO_API_KEY / RESEND_API_KEY is added in Vercel yet)
  res.status(200).json({
    ok: true,
    delivered: false,
    provider: 'sandbox',
    challengeToken,
    sandboxCode: code,
    expiresAt,
  });
}
