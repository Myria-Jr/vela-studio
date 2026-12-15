import crypto from 'node:crypto';

interface Req {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface Res {
  status: (code: number) => Res;
  setHeader?: (k: string, v: string) => void;
  json: (payload: unknown) => void;
  end?: () => void;
}

const FLUX_MODEL = 'black-forest-labs/FLUX.1-schnell';

function setCors(res: Res) {
  res.setHeader?.('Access-Control-Allow-Origin', '*');
  res.setHeader?.('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type, x-hf-token');
}

function readHeader(req: Req, name: string): string | undefined {
  const val = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  if (Array.isArray(val)) return val[0]?.trim();
  return typeof val === 'string' ? val.trim() : undefined;
}

function resolveHfToken(req: Req): string | null {
  const headerToken = readHeader(req, 'x-hf-token');
  if (headerToken && headerToken.length > 8) return headerToken;
  const envToken = process.env.HF_TOKEN?.trim() || process.env.HUGGINGFACE_TOKEN?.trim();
  return envToken || null;
}

function dimensionsForAspect(aspect?: string): { width: number; height: number } {
  if (aspect === '9:16') return { width: 576, height: 1024 };
  if (aspect === '1:1') return { width: 768, height: 768 };
  return { width: 1024, height: 576 };
}

function extractKeywords(prompt: string, segmentText?: string): string {
  const raw = `${segmentText || ''} ${prompt || ''}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const stop = new Set([
    'cinematic',
    'editorial',
    'photography',
    'representing',
    'high',
    'contrast',
    'studio',
    'lighting',
    'ultra',
    'detailed',
    'illustrating',
    'scene',
    'zero',
    'text',
    'natural',
    'der',
    'die',
    'das',
    'und',
    'oder',
    'ein',
    'eine',
    'einer',
    'eines',
    'ist',
    'sind',
    'war',
    'mit',
    'für',
    'auf',
    'von',
    'aus',
    'bei',
    'dem',
    'den',
    'des',
    'the',
    'and',
    'for',
    'with',
    'that',
    'this',
    'from',
    'into',
  ]);

  const unique: string[] = [];
  for (const w of raw) {
    if (stop.has(w) || unique.includes(w)) continue;
    unique.push(w);
    if (unique.length >= 3) break;
  }
  return unique.length > 0 ? unique.join(' ') : 'cinema studio camera';
}

async function generateWithFluxSchnell(
  hfToken: string,
  prompt: string,
  aspect?: string
): Promise<{ dataUrl: string; mimeType: string }> {
  const { width, height } = dimensionsForAspect(aspect);
  const resp = await fetch(
    `https://router.huggingface.co/hf-inference/models/${FLUX_MODEL}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
        Accept: 'image/jpeg',
      },
      body: JSON.stringify({
        inputs: prompt,
        parameters: {
          width,
          height,
          num_inference_steps: 4,
        },
      }),
    }
  );

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`HF Flux Fehler (${resp.status}): ${errText.slice(0, 180)}`);
  }

  const contentType = resp.headers.get('content-type') || 'image/jpeg';
  if (!contentType.startsWith('image/')) {
    const bodyText = await resp.text().catch(() => '');
    throw new Error(`Unerwartete Flux-Antwort (${contentType}): ${bodyText.slice(0, 160)}`);
  }

  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.byteLength < 500) {
    throw new Error('Flux-Schnell gab ein leeres Bild zurück.');
  }

  return {
    mimeType: contentType.split(';')[0],
    dataUrl: `data:${contentType.split(';')[0]};base64,${buf.toString('base64')}`,
  };
}

async function fetchWikimediaStock(
  query: string
): Promise<{ dataUrl: string; mimeType: string; attribution: string } | null> {
  const searchVariants = [query, 'studio filmmaking camera'];

  for (const q of searchVariants) {
    const apiUrl =
      'https://commons.wikimedia.org/w/api.php?' +
      new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrnamespace: '6',
        gsrlimit: '6',
        gsrsearch: `${q} filetype:bitmap`,
        prop: 'imageinfo',
        iiprop: 'url|mime|size',
        iiurlwidth: '1280',
        format: 'json',
        origin: '*',
      }).toString();

    const resp = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'VelaStudio/1.1 (https://vela-studio-ten.vercel.app)',
      },
    }).catch(() => null);

    if (!resp || !resp.ok) continue;
    const data = (await resp.json().catch(() => ({}))) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              url?: string;
              thumburl?: string;
              mime?: string;
              width?: number;
            }>;
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages || {});
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      const targetUrl = info?.thumburl || info?.url;
      const mime = info?.mime || 'image/jpeg';
      if (!targetUrl || (!mime.includes('jpeg') && !mime.includes('png') && !mime.includes('webp'))) {
        continue;
      }

      const imgResp = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'VelaStudio/1.1 (https://vela-studio-ten.vercel.app)',
        },
      }).catch(() => null);
      if (!imgResp || !imgResp.ok) continue;

      const buf = Buffer.from(await imgResp.arrayBuffer());
      if (buf.byteLength < 1000) continue;

      const resolvedMime = (imgResp.headers.get('content-type') || mime).split(';')[0];
      return {
        mimeType: resolvedMime,
        dataUrl: `data:${resolvedMime};base64,${buf.toString('base64')}`,
        attribution: page.title || 'Wikimedia Commons',
      };
    }
  }

  return null;
}

export default async function handler(req: Req, res: Res) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end?.();
    return;
  }

  if (req.method === 'GET') {
    res.status(200).json({
      ok: true,
      hfConfigured: Boolean(process.env.HF_TOKEN?.trim() || process.env.HUGGINGFACE_TOKEN?.trim()),
      model: FLUX_MODEL,
      fallback: 'wikimedia-commons',
      requestId: crypto.randomUUID(),
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method not allowed' });
    return;
  }

  try {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
      prompt?: string;
      segmentText?: string;
      aspect?: string;
    };

    const prompt = String(body.prompt || body.segmentText || '').trim();
    if (!prompt) {
      res.status(400).json({ message: 'B-Roll Prompt oder Segmenttext fehlt.' });
      return;
    }

    const hfToken = resolveHfToken(req);
    let fluxError: string | null = null;

    if (hfToken) {
      try {
        const flux = await generateWithFluxSchnell(hfToken, prompt, body.aspect);
        res.status(200).json({
          ok: true,
          source: 'flux-schnell',
          mimeType: flux.mimeType,
          dataUrl: flux.dataUrl,
          prompt,
        });
        return;
      } catch (err) {
        fluxError = err instanceof Error ? err.message : String(err);
      }
    }

    const keywords = extractKeywords(prompt, body.segmentText);
    const stock = await fetchWikimediaStock(keywords);
    if (stock) {
      res.status(200).json({
        ok: true,
        source: 'wikimedia-stock',
        mimeType: stock.mimeType,
        dataUrl: stock.dataUrl,
        attribution: stock.attribution,
        notice: fluxError
          ? `Flux-Schnell Fehler (${fluxError}) — echtes Stock-Foto von Wikimedia Commons geladen (${stock.attribution}).`
          : 'Kein HF_TOKEN konfiguriert — echtes Stock-Foto von Wikimedia Commons geladen.',
      });
      return;
    }

    res.status(hfToken ? 502 : 503).json({
      code: hfToken ? 'BROLL_FAILED' : 'MISSING_HF_TOKEN',
      message: hfToken
        ? `B-Roll konnte weder über Flux-Schnell (${fluxError || 'unbekannt'}) noch über Wikimedia Commons geladen werden.`
        : 'Kein HF_TOKEN konfiguriert und Wikimedia Stock-Suche lieferte keinen Treffer. Hinterlege HF_TOKEN in Vercel oder den Engine-Einstellungen.',
    });
  } catch (err) {
    res.status(500).json({
      message: err instanceof Error ? err.message : 'Unbekannter Fehler in /api/broll.',
    });
  }
}
