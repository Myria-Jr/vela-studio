import React from 'react';
import { useI18n } from '../../i18n/useI18n';

export const LanguageToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { lang, setLanguage } = useI18n();

  return (
    <div
      role="group"
      aria-label="Language"
      className={`inline-flex items-center rounded-[8px] bg-[#0A0A0A] border border-white/[0.12] p-0.5 shrink-0 ${className}`}
    >
      {(['de', 'en'] as const).map((code) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLanguage(code)}
            className={`px-2 h-7 rounded-[6px] font-mono text-[10.5px] uppercase transition ${
              active
                ? 'bg-white text-black font-semibold'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
};
