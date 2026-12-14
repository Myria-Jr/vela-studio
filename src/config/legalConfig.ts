function readEnv(key: string, fallback: string): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const val = metaEnv?.[key]?.trim();
    return val || fallback;
  } catch {
    return fallback;
  }
}

export const LEGAL_OPERATOR = {
  brandName: 'Vela Studio',
  legalName: readEnv('VITE_LEGAL_NAME', 'Finley Greibich / Vela Studio (Einzelunternehmen)'),
  address: readEnv('VITE_LEGAL_ADDRESS', 'Musterstraße 12 · 10115 Berlin · Deutschland'),
  email: readEnv('VITE_LEGAL_EMAIL', 'kontakt@vela.studio'),
  phone: readEnv('VITE_LEGAL_PHONE', 'Support über E-Mail / Website'),
  vatId: readEnv('VITE_LEGAL_VAT_ID', 'Kleinunternehmerregelung / USt-IdNr. auf Anfrage'),
  hosting: 'Vercel Inc. (San Francisco, CA, USA · EU-US DPF)',
  payments: 'Stripe Payments Europe, Ltd. (Dublin, Irland)',
};
