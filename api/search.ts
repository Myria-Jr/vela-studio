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

export interface WebSearchResultItem {
  title: string;
  snippet: string;
  url: string;
  domain: string;
  source: 'wikipedia' | 'duckduckgo';
}

function setCors(res: Res) {
  res.setHeader?.('Access-Control-Allow-Origin', '*');
  res.setHeader?.('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type');
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeDomain(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.replace(/^www\./i, '');
  } catch {
    return 'web';
  }
}

async function searchWikipedia(query: string, lang: 'de' | 'en'): Promise<WebSearchResultItem[]> {
  try {
    const url =
      `https://${lang}.wikipedia.org/w/api.php?` +
      new URLSearchParams({
        action: 'query',
        list: 'search',
        srsearch: query,
        srlimit: '4',
        format: 'json',
        utf8: '1',
        origin: '*',
      }).toString();

    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'VelaStudio/1.2 (https://vela-studio-ten.vercel.app)',
      },
    });
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    };
    const items = json.query?.search || [];
    return items
      .filter((it) => it.title)
      .map((it) => {
        const title = String(it.title);
        const pageUrl = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
        return {
          title,
          snippet: stripHtml(String(it.snippet || '')),
          url: pageUrl,
          domain: `${lang}.wikipedia.org`,
          source: 'wikipedia' as const,
        };
      });
  } catch {
    return [];
  }
}

async function searchDuckDuckGoInstant(query: string): Promise<WebSearchResultItem[]> {
  try {
    const url =
      'https://api.duckduckgo.com/?' +
      new URLSearchParams({
        q: query,
        format: 'json',
        no_html: '1',
        skip_disambig: '1',
      }).toString();

    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'VelaStudio/1.2 (https://vela-studio-ten.vercel.app)',
      },
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      Heading?: string;
      AbstractText?: string;
      AbstractURL?: string;
      RelatedTopics?: Array<{
        Text?: string;
        FirstURL?: string;
        Topics?: Array<{ Text?: string; FirstURL?: string }>;
      }>;
    };

    const out: WebSearchResultItem[] = [];
    if (data.AbstractText && data.AbstractURL) {
      out.push({
        title: data.Heading || query,
        snippet: stripHtml(data.AbstractText),
        url: data.AbstractURL,
        domain: safeDomain(data.AbstractURL),
        source: 'duckduckgo',
      });
    }

    for (const rel of data.RelatedTopics || []) {
      const candidates = Array.isArray(rel.Topics) ? rel.Topics : [rel];
      for (const c of candidates) {
        if (c.Text && c.FirstURL && out.length < 4) {
          out.push({
            title: c.Text.split(' - ')[0].slice(0, 80),
            snippet: stripHtml(c.Text),
            url: c.FirstURL,
            domain: safeDomain(c.FirstURL),
            source: 'duckduckgo',
          });
        }
      }
    }
    return out;
  } catch {
    return [];
  }
}

async function searchDuckDuckGoHtml(query: string): Promise<WebSearchResultItem[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html',
      },
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const results: WebSearchResultItem[] = [];

    const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snipRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;

    const links: Array<{ url: string; title: string }> = [];
    let m: RegExpExecArray | null;
    while ((m = linkRegex.exec(html)) && links.length < 5) {
      let href = m[1];
      const uddg = href.match(/[?&]uddg=([^&]+)/);
      if (uddg) {
        try {
          href = decodeURIComponent(uddg[1]);
        } catch {
          // Keep original href
        }
      }
      if (!href.startsWith('http')) continue;
      links.push({ url: href, title: stripHtml(m[2]) });
    }

    const snippets: string[] = [];
    while ((m = snipRegex.exec(html)) && snippets.length < links.length) {
      snippets.push(stripHtml(m[1]));
    }

    for (let i = 0; i < links.length; i++) {
      results.push({
        title: links[i].title || links[i].url,
        snippet: snippets[i] || links[i].title,
        url: links[i].url,
        domain: safeDomain(links[i].url),
        source: 'duckduckgo',
      });
    }
    return results;
  } catch {
    return [];
  }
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
      providers: ['wikipedia', 'duckduckgo'],
      apiKeyRequired: false,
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
      query?: string;
      lang?: string;
      limit?: number;
    };

    const query = String(body.query || '').trim();
    if (!query) {
      res.status(400).json({ message: 'Suchbegriff fehlt.' });
      return;
    }

    const lang = body.lang === 'en' ? 'en' : 'de';
    const limit = Math.max(1, Math.min(8, Number(body.limit) || 5));

    const [wiki, ddgInstant, ddgHtml] = await Promise.all([
      searchWikipedia(query, lang),
      searchDuckDuckGoInstant(query),
      searchDuckDuckGoHtml(query),
    ]);

    const seen = new Set<string>();
    const combined: WebSearchResultItem[] = [];
    for (const item of [...ddgHtml, ...wiki, ...ddgInstant]) {
      const key = item.url.replace(/\/$/, '').toLowerCase();
      if (seen.has(key) || (!item.snippet && !item.title)) continue;
      seen.add(key);
      combined.push(item);
      if (combined.length >= limit) break;
    }

    res.status(200).json({
      ok: true,
      query,
      results: combined,
      note:
        combined.length === 0
          ? 'Keine freien Web-Snippets zu diesem Suchbegriff gefunden.'
          : undefined,
    });
  } catch (err) {
    res.status(500).json({
      message: err instanceof Error ? err.message : 'Fehler in /api/search.',
    });
  }
}
