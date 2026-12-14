/**
 * Vercel Serverless Function: Opens the Stripe Customer Billing Portal.
 */
interface Req {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface Res {
  status: (code: number) => Res;
  json: (payload: unknown) => void;
}

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method not allowed' });
    return;
  }

  const secret = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secret) {
    res.status(503).json({
      message: 'STRIPE_SECRET_KEY ist in Vercel noch nicht konfiguriert.',
    });
    return;
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
    customerId?: string;
    returnUrl?: string;
  };

  if (!body.customerId) {
    res.status(400).json({ message: 'Stripe Customer ID fehlt für das Kundenportal.' });
    return;
  }

  const params = new URLSearchParams();
  params.set('customer', body.customerId);
  params.set('return_url', body.returnUrl || 'https://vela-studio-ten.vercel.app/');

  const portalRes = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });
  const session = (await portalRes.json()) as { url?: string; error?: { message?: string } };
  if (!portalRes.ok || !session.url) {
    res.status(portalRes.status || 500).json({
      message: session.error?.message || 'Billing Portal konnte nicht geöffnet werden.',
    });
    return;
  }
  res.status(200).json({ url: session.url });
}
