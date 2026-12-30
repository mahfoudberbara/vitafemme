import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export type LegalDocType = 'privacy' | 'terms' | null;

interface Props {
  docType: LegalDocType;
  onClose: () => void;
}

export default function LegalModal({ docType, onClose }: Props) {
  const { t } = useApp();
  const year = new Date().getFullYear();

  const privacySections = [
    { title: t('legalPriv1Title'), body: t('legalPriv1Body') },
    { title: t('legalPriv2Title'), body: t('legalPriv2Body') },
    { title: t('legalPriv3Title'), body: t('legalPriv3Body') },
    { title: t('legalPriv4Title'), body: t('legalPriv4Body') },
    { title: t('legalPriv5Title'), body: t('legalPriv5Body') },
  ];

  const termsSections = [
    { title: t('legalTerm1Title'), body: t('legalTerm1Body') },
    { title: t('legalTerm2Title'), body: t('legalTerm2Body') },
    { title: t('legalTerm3Title'), body: t('legalTerm3Body') },
    { title: t('legalTerm4Title'), body: t('legalTerm4Body', { year }) },
    { title: t('legalTerm5Title'), body: t('legalTerm5Body') },
  ];

  const sections = docType === 'privacy' ? privacySections : termsSections;

  return (
    <AnimatePresence>
      {docType && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={docType === 'privacy' ? t('legalPrivacyTitle') : t('legalTermsTitle')}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-[28px] bg-surface text-ink shadow-2xl border border-black/6 dark:border-white/10 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-black/6 dark:border-white/10 shrink-0">
              <div>
                <h2 className="text-xl font-bold text-ink">
                  {docType === 'privacy' ? t('legalPrivacyTitle') : t('legalTermsTitle')}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {t('legalLastUpdated', { year })}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('close')}
                className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 text-sm leading-relaxed text-ink-secondary">
              {sections.map((sec) => (
                <section key={sec.title} className="space-y-2">
                  <h3 className="text-base font-bold text-ink">{sec.title}</h3>
                  <p>{sec.body}</p>
                </section>
              ))}
            </div>

            <div className="px-6 py-4 border-t border-black/6 dark:border-white/10 flex justify-end shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-95 cursor-pointer"
              >
                {t('close')}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
