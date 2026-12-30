import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, CreditCard, Loader2, ExternalLink, CheckCircle2, AlertCircle } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  fetchChargilyConfig,
  createChargilyCheckout,
  ChargilyPlan,
  ChargilyPlanId,
} from '../services/payments';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function PremiumModal({ open, onClose }: Props) {
  const { t, language, languageInfo } = useApp();
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [mode, setMode] = useState<'test' | 'live'>('test');
  const [plans, setPlans] = useState<ChargilyPlan[]>([
    { id: 'monthly', name: 'Monthly', amountDzd: 800, durationDays: 30 },
    {
      id: 'annual',
      name: 'Annual',
      amountDzd: 5900,
      durationDays: 365,
      discountPercent: 39,
      monthlyEquivalentDzd: 492,
    },
  ]);
  const [selectedPlan, setSelectedPlan] = useState<ChargilyPlanId>('annual');
  const [creating, setCreating] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCheckoutUrl(null);
    setError(null);
    setLoadingConfig(true);
    fetchChargilyConfig()
      .then((cfg) => {
        setConfigured(cfg.configured);
        setMode(cfg.mode);
        if (cfg.plans?.length) setPlans(cfg.plans);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : t('errPaymentLoad'));
      })
      .finally(() => setLoadingConfig(false));
  }, [open]);

  const handleCheckout = async () => {
    setCreating(true);
    setError(null);
    setCheckoutUrl(null);
    try {
      const res = await createChargilyCheckout(selectedPlan, language);
      sessionStorage.setItem('vf_last_chargily_checkout', res.checkoutId);
      setCheckoutUrl(res.checkoutUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errPaymentCheckout'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('chargilyTitle')}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[28px] bg-surface text-ink shadow-2xl border border-black/6 dark:border-white/10 p-6 md:p-8 space-y-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-ink">{t('chargilyTitle')}</h2>
                <p className="text-sm text-ink-secondary mt-1">{t('chargilySub')}</p>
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

            {mode === 'test' && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 rounded-xl px-4 py-2.5">
                {t('chargilyTestModeNote')}
              </p>
            )}

            {loadingConfig ? (
              <div className="py-8 flex items-center justify-center text-primary gap-2 text-sm font-medium">
                <Loader2 size={18} className="animate-spin" />
                {t('loading')}
              </div>
            ) : !configured ? (
              <div className="rounded-2xl bg-bg p-5 space-y-2 border border-black/6 dark:border-white/10">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold text-sm">
                  <AlertCircle size={18} />
                  {t('chargilySetupTitle')}
                </div>
                <p className="text-sm text-ink-secondary leading-relaxed">
                  {t('chargilySetupDesc')}
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {plans.map((plan) => {
                    const active = selectedPlan === plan.id;
                    const monthlyBase = plans.find((p) => p.id === 'monthly')?.amountDzd ?? 800;
                    const fullYearPrice = monthlyBase * 12;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => {
                          setSelectedPlan(plan.id);
                          setCheckoutUrl(null);
                        }}
                        className={`text-start p-5 rounded-2xl border transition-all cursor-pointer ${
                          active
                            ? 'border-primary bg-primary-soft'
                            : 'border-black/8 dark:border-white/10 bg-bg hover:border-primary/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-ink-muted">
                            {plan.id === 'annual' ? t('planAnnual') : t('planMonthly')}
                          </p>
                          {plan.id === 'annual' && plan.discountPercent ? (
                            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 px-2 py-0.5 rounded-lg tabular-nums">
                              {t('planSavePercent', { percent: plan.discountPercent })}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-2 flex items-baseline gap-2 flex-wrap tabular-nums">
                          <p className="text-2xl font-bold text-ink">
                            {plan.amountDzd.toLocaleString(languageInfo.locale)} DZD
                          </p>
                          {plan.id === 'annual' && fullYearPrice > plan.amountDzd && (
                            <span className="text-xs text-ink-muted line-through">
                              {fullYearPrice.toLocaleString(languageInfo.locale)} DZD
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                          {plan.id === 'annual' && plan.monthlyEquivalentDzd
                            ? `${t('planPerMonthApprox', { amount: `${plan.monthlyEquivalentDzd.toLocaleString(languageInfo.locale)} DZD` })} · ${plan.durationDays} ${t('days')}`
                            : `${plan.durationDays} ${t('days')}`}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs text-ink-secondary bg-bg rounded-xl px-4 py-2.5 text-center border border-black/5 dark:border-white/5">
                  {t('chargilyIntlRef')}
                </p>

                {error && (
                  <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400">
                    {error}
                  </p>
                )}

                {checkoutUrl ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 size={18} />
                      {t('chargilyReady')}
                    </div>
                    <a
                      href={checkoutUrl}
                      target="_top"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-primary text-white text-sm font-semibold hover:opacity-95"
                    >
                      <ExternalLink size={16} />
                      {t('chargilyOpenCheckout')}
                    </a>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleCheckout}
                    disabled={creating}
                    className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-primary text-white text-sm font-semibold hover:opacity-95 cursor-pointer disabled:opacity-60"
                  >
                    {creating ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        {t('loading')}
                      </>
                    ) : (
                      <>
                        <CreditCard size={17} />
                        {t('chargilyPayBtn')}
                      </>
                    )}
                  </button>
                )}
              </>
            )}

            <p className="text-xs text-ink-muted text-center">{t('chargilyMethodsNote')}</p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
