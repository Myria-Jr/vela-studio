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
  brandName: 'Vela Studio (Open Beta)',
  legalName: readEnv('VITE_LEGAL_NAME', 'Vela Studio Open-Beta-Projekt (Angaben vor Produktivbetrieb über VITE_LEGAL_NAME setzen)'),
  address: readEnv('VITE_LEGAL_ADDRESS', 'Betreiberadresse vor kommerziellem Start via VITE_LEGAL_ADDRESS hinterlegen'),
  email: readEnv('VITE_LEGAL_EMAIL', 'kontakt@vela.studio'),
  phone: readEnv('VITE_LEGAL_PHONE', 'Support über E-Mail / Website'),
  vatId: readEnv('VITE_LEGAL_VAT_ID', 'Keine kostenpflichtigen Tarife aktiv (Open Beta)'),
  hosting: 'Vercel Inc. (Hosting & optionale API-Endpunkte)',
  payments: 'Derzeit keine Zahlungsabwicklung aktiv (Open Beta kostenlos)',
};
