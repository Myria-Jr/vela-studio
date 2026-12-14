import { useEffect, useState } from 'react';
import { LanguageCode, TRANSLATIONS, TranslationKey } from './translations.ts';

const LANG_KEY = 'vela_lang_v1';
const LANG_EVENT = 'vela:lang-changed';

export function getInitialLanguage(): LanguageCode {
  if (typeof window === 'undefined') return 'de';
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'de' || saved === 'en') return saved;
    const nav = (navigator.language || 'de').toLowerCase();
    return nav.startsWith('de') ? 'de' : 'en';
  } catch {
    return 'de';
  }
}

export function setLanguage(lang: LanguageCode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang;
    window.dispatchEvent(new Event(LANG_EVENT));
  } catch {
    // Ignore storage error
  }
}

export function useI18n() {
  const [lang, setLangState] = useState<LanguageCode>(getInitialLanguage);

  useEffect(() => {
    const sync = () => setLangState(getInitialLanguage());
    window.addEventListener(LANG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(LANG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const t = (key: TranslationKey): string => TRANSLATIONS[lang][key];

  return { lang, setLanguage, t };
}
