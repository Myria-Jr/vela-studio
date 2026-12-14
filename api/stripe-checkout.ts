/**
 * Vercel Serverless Function: Creates a real Stripe Checkout Session for Vela Pro / Studio.
 * Reads STRIPE_SECRET_KEY and STRIPE_PRICE_{PRO|STUDIO}_{MONTHLY|YEARLY} from Vercel Env Vars.
 */
interface Req {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface Res {
  status: (code: number) => Res;
  setHeader?: (k: string, v: string) => void;
  json: (payload: unknown) => void;
  end?: () => void;
}

function resolvePriceId(plan: string, interval: string): string | undefined {
  const key = `STRIPE_PRICE_${plan.toUpperCase()}_${interval === 'yearly' ? 'YEARLY' : 'MONTHLY'}`;
  return process.env[key];
}

function resolveFallbackPriceData(plan: string, interval: string): {
  unitAmount: number;
  productName: string;
  intervalUnit: 'month' | 'year';
} {
  const yearly = interval === 'yearly';
  if (plan === 'studio') {
    return {
      unitAmount: yearly ? 22800 : 2400,
      productName: 'Vela Studio',
      intervalUnit: yearly ? 'year' : 'month',
    };
  }
  return {
    unitAmount: yearly ? 8400 : 900,
    productName: 'Vela Pro',
    intervalUnit: yearly ? 'year' : 'month',
  };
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

  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret) {
    res.status(503).json({
      mode: 'unconfigured',
      message:
        'STRIPE_SECRET_KEY fehlt in den Vercel Umgebungsvariablen. Bitte Stripe-Account verbinden.',
    });
    return;
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    plan?: string;
    interval?: string;
    email?: string;
    origin?: string;
  };

  const plan = body.plan === 'studio' ? 'studio' : 'pro';
  const interval = body.interval === 'yearly' ? 'yearly' : 'monthly';
  const originHeader = Array.isArray(req.headers.origin) ? req.headers.origin[0] : req.headers.origin;
  const hostHeader = Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host;
  const baseUrl =
    body.origin && /^https?:\/\//.test(body.origin)
      ? body.origin
      : originHeader || (hostHeader ? `https://${hostHeader}` : 'https://vela-studio-ten.vercel.app');

  const params = new URLSearchParams();
  params.set('mode', 'subscription');
  params.set('success_url', `${baseUrl}/?checkout=success&plan=${plan}&session_id={CHECKOUT_SESSION_ID}`);
  params.set('cancel_url', `${baseUrl}/?checkout=cancelled`);
  params.set('allow_promotion_codes', 'true');
  params.set('metadata[plan]', plan);
  params.set('metadata[interval]', interval);

  if (body.email && body.email.includes('@')) {
    params.set('customer_email', body.email);
  }

  const priceId = resolvePriceId(plan, interval);
  if (priceId) {
    params.set('line_items[0][price]', priceId);
    params.set('line_items[0][quantity]', '1');
  } else {
    const spec = resolveFallbackPriceData(plan, interval);
    params.set('line_items[0][price_data][currency]', 'eur');
    params.set('line_items[0][price_data][unit_amount]', String(spec.unitAmount));
    params.set('line_items[0][price_data][recurring][interval]', spec.intervalUnit);
    params.set('line_items[0][price_data][product_data][name]', spec.productName);
    params.set('line_items[0][price_data][product_data][tax_code]', process.env.STRIPE_TAX_CODE || 'txcd_10103001');
    params.set('line_items[0][quantity]', '1');
  }

  try {
    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const session = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !session.url) {
      res.status(stripeRes.status || 500).json({
        mode: 'unconfigured',
        message: session.error?.message || 'Stripe Checkout Session konnte nicht erstellt werden.',
      });
      return;
    }
    res.status(200).json({ mode: 'live-checkout', url: session.url });
  } catch (err) {
    res.status(500).json({
      mode: 'unconfigured',
      message: err instanceof Error ? err.message : 'Stripe network error',
    });
  }
}
