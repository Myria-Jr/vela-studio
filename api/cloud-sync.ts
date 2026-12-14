import crypto from 'node:crypto';
import { del, get, put } from '@vercel/blob';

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
  return (
    process.env.AUTH_CODE_SECRET ||
    process.env.STRIPE_SECRET_KEY ||
    process.env.BLOB_READ_WRITE_TOKEN ||
    'vela-cloud-auth-secret-v1'
  );
}

function verifySessionToken(token: string, email: string): boolean {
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

function workspacePath(email: string): string {
  const hash = crypto.createHash('sha256').update(email.toLowerCase()).digest('hex');
  return `vela-workspaces/${hash}.json`;
}

function setCors(res: Res) {
  res.setHeader?.('Access-Control-Allow-Origin', '*');
  res.setHeader?.('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type');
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
    res.status(503).json({ mode: 'local-fallback', message: 'Cloud storage not configured.' });
    return;
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    action?: 'save' | 'load' | 'delete';
    email?: string;
    cloudToken?: string;
    workspace?: unknown;
  };

  const email = (body.email || '').trim().toLowerCase();
  if (!email || !body.cloudToken || !verifySessionToken(body.cloudToken, email)) {
    res.status(401).json({ message: 'Valid signed-in cloud session required.' });
    return;
  }

  const keyPath = workspacePath(email);

  try {
    if (body.action === 'load') {
      const result = await get(keyPath, { access: 'private', useCache: false });
      if (!result || result.statusCode !== 200 || !result.stream) {
        res.status(200).json({ ok: true, workspace: null });
        return;
      }
      const txt = await new Response(result.stream).text();
      res.status(200).json({ ok: true, workspace: JSON.parse(txt) });
      return;
    }

    if (body.action === 'save') {
      const serialized = JSON.stringify({
        ...(body.workspace && typeof body.workspace === 'object' ? body.workspace : {}),
        syncedAtMs: Date.now(),
        email,
      });
      if (serialized.length > 4_200_000) {
        res.status(413).json({ message: 'Cloud workspace payload exceeds 4 MB limit.' });
        return;
      }
      await put(keyPath, serialized, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
      });
      res.status(200).json({ ok: true, syncedAtMs: Date.now() });
      return;
    }

    if (body.action === 'delete') {
      await del(keyPath).catch(() => undefined);
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ message: 'Invalid action' });
  } catch (err) {
    res.status(500).json({
      message: err instanceof Error ? err.message : 'Cloud sync error',
    });
  }
}
