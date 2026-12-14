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

export default async function handler(req: Req, res: Res) {
  res.setHeader?.('Access-Control-Allow-Origin', '*');
  res.setHeader?.('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end?.();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ verified: false, message: 'Method not allowed' });
    return;
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    email?: string;
    code?: string;
    challengeToken?: string;
    lang?: string;
  };

  const lang = body.lang === 'en' ? 'en' : 'de';
  const email = (body.email || '').trim().toLowerCase();
  const code = (body.code || '').trim();
  const token = (body.challengeToken || '').trim();

  if (!email || !code || !token || !token.includes('.')) {
    res.status(400).json({
      verified: false,
      message: lang === 'de' ? 'Bitte gültigen 6-stelligen Code eingeben.' : 'Please enter a valid 6-digit code.',
    });
    return;
  }

  const [payloadB64, sigB64] = token.split('.', 2);
  const expectedSig = crypto.createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64 || '', 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(400).json({
      verified: false,
      message: lang === 'de' ? 'Prüf-Token ungültig. Bitte Code neu anfordern.' : 'Invalid verification session. Request a new code.',
    });
    return;
  }

  let parsed: { email?: string; exp?: number; salt?: string; h?: string };
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    res.status(400).json({ verified: false, message: 'Malformed verification token' });
    return;
  }

  if (!parsed.exp || Date.now() > parsed.exp) {
    res.status(400).json({
      verified: false,
      message: lang === 'de' ? 'Code abgelaufen. Bitte neu senden.' : 'Verification code expired. Please resend.',
    });
    return;
  }

  if (parsed.email !== email) {
    res.status(400).json({
      verified: false,
      message: lang === 'de' ? 'E-Mail stimmt nicht überein.' : 'Email mismatch.',
    });
    return;
  }

  const candidateHash = crypto
    .createHash('sha256')
    .update(`${parsed.salt || ''}:${email}:${code}:${getSecret()}`)
    .digest('hex');

  const hBuf = Buffer.from(parsed.h || '', 'utf8');
  const cBuf = Buffer.from(candidateHash, 'utf8');

  if (hBuf.length !== cBuf.length || !crypto.timingSafeEqual(hBuf, cBuf)) {
    res.status(400).json({
      verified: false,
      message: lang === 'de' ? 'Code ist nicht korrekt.' : 'Incorrect verification code.',
    });
    return;
  }

  res.status(200).json({ verified: true, email });
}
