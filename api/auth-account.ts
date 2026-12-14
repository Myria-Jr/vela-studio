import crypto from 'node:crypto';
import { get, put } from '@vercel/blob';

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

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  provider: 'email' | 'google';
  avatarUrl?: string;
  passwordDigest?: string;
  createdAt: string;
  updatedAt: string;
}

function getSecret(): string {
  return (
    process.env.AUTH_CODE_SECRET ||
    process.env.STRIPE_SECRET_KEY ||
    process.env.BLOB_READ_WRITE_TOKEN ||
    'vela-cloud-auth-secret-v1'
  );
}

function accountPath(email: string): string {
  const hash = crypto.createHash('sha256').update(email.toLowerCase()).digest('hex');
  return `vela-accounts/${hash}.json`;
}

function hashPassword(password: string, existingSalt?: string): string {
  const salt = existingSalt || crypto.randomBytes(12).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedDigest: string): boolean {
  const [salt, expectedHex] = storedDigest.split(':');
  if (!salt || !expectedHex) return false;
  const candidate = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export function issueSessionToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), iat: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string, email: string): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.', 2);
  const expected = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email?: string;
    };
    return parsed.email === email.toLowerCase();
  } catch {
    return false;
  }
}

async function readAccount(email: string): Promise<StoredAccount | null> {
  try {
    const result = await get(accountPath(email), { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    const text = await new Response(result.stream).text();
    return JSON.parse(text) as StoredAccount;
  } catch {
    return null;
  }
}

async function writeAccount(account: StoredAccount): Promise<void> {
  await put(accountPath(account.email), JSON.stringify(account), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  });
}

function setCors(res: Res) {
  res.setHeader?.('Access-Control-Allow-Origin', '*');
  res.setHeader?.('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type');
}

function sanitizeUser(acc: StoredAccount) {
  return {
    id: acc.id,
    name: acc.name,
    email: acc.email,
    emailVerified: acc.emailVerified,
    provider: acc.provider,
    avatarUrl: acc.avatarUrl,
    createdAt: acc.createdAt,
  };
}

export default async function handler(req: Req, res: Res) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end?.();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method not allowed' });
    return;
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    res.status(503).json({ mode: 'local-fallback', message: 'Cloud storage token not configured.' });
    return;
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    action?: 'signup' | 'verify' | 'signin' | 'google' | 'update-profile';
    email?: string;
    name?: string;
    password?: string;
    avatarUrl?: string;
    sessionToken?: string;
    lang?: string;
  };

  const lang = body.lang === 'en' ? 'en' : 'de';
  const email = (body.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ message: lang === 'de' ? 'Ungültige E-Mail-Adresse.' : 'Invalid email address.' });
    return;
  }

  try {
    if (body.action === 'signup') {
      const password = body.password || '';
      if (password.length < 6) {
        res.status(400).json({
          message: lang === 'de' ? 'Passwort mindestens 6 Zeichen lang.' : 'Password must be at least 6 characters.',
        });
        return;
      }
      const existing = await readAccount(email);
      if (existing && existing.emailVerified) {
        res.status(409).json({
          message:
            lang === 'de'
              ? 'Für diese E-Mail existiert bereits ein bestätigtes Konto. Bitte anmelden.'
              : 'A verified account already exists for this email. Please sign in.',
        });
        return;
      }

      const now = new Date().toISOString();
      const account: StoredAccount = {
        id: existing?.id || `usr-${Date.now()}`,
        name: (body.name || email.split('@')[0]).trim().slice(0, 80),
        email,
        emailVerified: false,
        provider: 'email',
        passwordDigest: hashPassword(password),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      await writeAccount(account);
      res.status(200).json({ user: sanitizeUser(account) });
      return;
    }

    if (body.action === 'verify') {
      const existing = await readAccount(email);
      const now = new Date().toISOString();
      const account: StoredAccount = existing || {
        id: `usr-${Date.now()}`,
        name: (body.name || email.split('@')[0]).trim().slice(0, 80),
        email,
        emailVerified: true,
        provider: 'email',
        createdAt: now,
        updatedAt: now,
      };
      account.emailVerified = true;
      account.updatedAt = now;
      await writeAccount(account);
      res.status(200).json({
        user: sanitizeUser(account),
        cloudToken: issueSessionToken(email),
      });
      return;
    }

    if (body.action === 'signin') {
      const existing = await readAccount(email);
      if (!existing) {
        res.status(404).json({
          message:
            lang === 'de'
              ? 'Kein Cloud-Konto für diese E-Mail gefunden. Bitte zuerst registrieren.'
              : 'No account found for this email. Please create an account first.',
        });
        return;
      }
      if (!existing.passwordDigest || !verifyPassword(body.password || '', existing.passwordDigest)) {
        res.status(401).json({
          message: lang === 'de' ? 'Falsches Passwort.' : 'Incorrect password.',
        });
        return;
      }
      res.status(200).json({
        user: sanitizeUser(existing),
        needsVerification: !existing.emailVerified,
        cloudToken: existing.emailVerified ? issueSessionToken(email) : undefined,
      });
      return;
    }

    if (body.action === 'google') {
      const existing = await readAccount(email);
      const now = new Date().toISOString();
      const account: StoredAccount = existing || {
        id: `google-${email.replace(/[^a-z0-9]/g, '-')}`,
        name: (body.name || email.split('@')[0]).trim().slice(0, 80),
        email,
        emailVerified: true,
        provider: 'google',
        createdAt: now,
        updatedAt: now,
      };
      account.emailVerified = true;
      if (body.name?.trim()) account.name = body.name.trim().slice(0, 80);
      account.updatedAt = now;
      await writeAccount(account);
      res.status(200).json({
        user: sanitizeUser(account),
        cloudToken: issueSessionToken(email),
      });
      return;
    }

    if (body.action === 'update-profile') {
      if (!body.sessionToken || !verifySessionToken(body.sessionToken, email)) {
        res.status(401).json({ message: 'Unauthorized profile update' });
        return;
      }
      const existing = await readAccount(email);
      if (!existing) {
        res.status(404).json({ message: 'Account not found' });
        return;
      }
      if (body.name?.trim()) existing.name = body.name.trim().slice(0, 80);
      if (typeof body.avatarUrl === 'string' && body.avatarUrl.length < 300000) {
        existing.avatarUrl = body.avatarUrl || undefined;
      }
      existing.updatedAt = new Date().toISOString();
      await writeAccount(existing);
      res.status(200).json({ user: sanitizeUser(existing) });
      return;
    }

    res.status(400).json({ message: 'Unknown action' });
  } catch (err) {
    res.status(500).json({
      message: err instanceof Error ? err.message : 'Cloud account error',
    });
  }
}
