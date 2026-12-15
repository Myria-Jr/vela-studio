import React from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { PricingSection } from './PricingSection';

export const PricingModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isPricingModalOpen);
  const setOpen = useEditorStore((s) => s.setPricingModalOpen);
  const { t } = useI18n();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="w-full max-w-4xl max-h-[90dvh] rounded-[14px] bg-black border border-white/[0.16] flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between shrink-0">
          <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#A1A1A1]">
            {t('pricingTag')}
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t('close')}
            className="w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <PricingSection onSelectFree={() => setOpen(false)} />
        </div>
      </motion.div>
    </div>
  );
};
