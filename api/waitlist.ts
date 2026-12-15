import crypto from 'node:crypto';
import { put } from '@vercel/blob';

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

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    email?: string;
    note?: string;
    lang?: string;
  };

  const lang = body.lang === 'en' ? 'en' : 'de';
  const email = (body.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({
      message: lang === 'de' ? 'Bitte eine gültige E-Mail-Adresse eingeben.' : 'Please enter a valid email address.',
    });
    return;
  }

  const entry = {
    email,
    note: String(body.note || '').trim().slice(0, 240),
    plan: 'pro_waitlist',
    createdAt: new Date().toISOString(),
  };

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const hash = crypto.createHash('sha256').update(email).digest('hex');
      await put(`vela-waitlist/${hash}.json`, JSON.stringify(entry), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
      });
      res.status(200).json({ ok: true, persisted: 'cloud' });
      return;
    } catch (err) {
      res.status(500).json({
        message: err instanceof Error ? err.message : 'Wartelisten-Speicherung fehlgeschlagen.',
      });
      return;
    }
  }

  res.status(200).json({ ok: true, persisted: 'session' });
}
