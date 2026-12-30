import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, CreditCard, Globe, Loader2, ExternalLink, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import {
  fetchChargilyConfig,
  createChargilyCheckout,
  getInternationalCheckoutUrl,
  INTERNATIONAL_PLANS,
  ChargilyPlan,
  ChargilyPlanId,
} from '../services/payments';

interface Props {
  open: boolean;
  onClose: () => void;
}

type PaymentRegion = 'international' | 'algeria';

const CARD_METHODS = ['Visa', 'Mastercard', 'Amex', 'Apple Pay', 'Google Pay', 'PayPal'];

export default function PremiumModal({ open, onClose }: Props) {
  const { t, language, languageInfo } = useApp();
  const [region, setRegion] = useState<PaymentRegion>('international');
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [mode, setMode] = useState<'test' | 'live'>('live');
  const [dzPlans, setDzPlans] = useState<ChargilyPlan[]>([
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

  const intlCheckoutUrl = getInternationalCheckoutUrl(selectedPlan);

  useEffect(() => {
    if (!open) return;
    setCheckoutUrl(null);
    setError(null);
    setLoadingConfig(true);
    fetchChargilyConfig()
      .then((cfg) => {
        setConfigured(cfg.configured);
        setApiUnavailable(Boolean(cfg.apiUnavailable));
        setMode(cfg.mode);
        if (cfg.plans?.length) setDzPlans(cfg.plans);
      })
      .catch(() => {
        setConfigured(false);
        setApiUnavailable(true);
      })
      .finally(() => setLoadingConfig(false));
  }, [open]);

  const handleChargilyCheckout = async () => {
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

  const formatUsd = (amount: number) => {
    try {
      return new Intl.NumberFormat(languageInfo.locale, {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      return `$${amount.toFixed(2)}`;
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={t('intlPayTitle')}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[28px] bg-surface text-ink shadow-2xl border border-black/6 dark:border-white/10 p-6 md:p-8 space-y-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-ink">{t('intlPayTitle')}</h2>
                <p className="text-sm text-ink-secondary mt-1">
                  {region === 'international' ? t('intlPaySub') : t('chargilySub')}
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

            {/* Region toggle: International (default) vs Algeria */}
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-gray-100 dark:bg-white/5">
              <button
                type="button"
                onClick={() => {
                  setRegion('international');
                  setError(null);
                  setCheckoutUrl(null);
                }}
                className={`flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  region === 'international'
                    ? 'bg-surface text-primary shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Globe size={15} />
                <span>{t('intlTabGlobal')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegion('algeria');
                  setError(null);
                  setCheckoutUrl(null);
                }}
                className={`flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  region === 'algeria'
                    ? 'bg-surface text-primary shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <CreditCard size={15} />
                <span>{t('intlTabAlgeria')}</span>
              </button>
            </div>

            {region === 'international' ? (
              <>
                {/* International USD Plans */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {INTERNATIONAL_PLANS.map((plan) => {
                    const active = selectedPlan === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setSelectedPlan(plan.id)}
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
                          <p className="text-2xl font-bold text-ink">{formatUsd(plan.amountUsd)}</p>
                          {plan.id === 'annual' && plan.fullYearUsd && (
                            <span className="text-xs text-ink-muted line-through">
                              {formatUsd(plan.fullYearUsd)}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-ink-secondary tabular-nums">
                          {plan.id === 'annual' && plan.monthlyEquivalentUsd
                            ? `${t('planPerMonthApprox', { amount: formatUsd(plan.monthlyEquivalentUsd) })} · ${plan.durationDays} ${t('days')}`
                            : `${plan.durationDays} ${t('days')}`}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Supported international payment brands */}
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs font-semibold text-ink-secondary py-2.5 border-y border-black/6 dark:border-white/10">
                  {CARD_METHODS.map((brand) => (
                    <span key={brand} className="whitespace-nowrap">
                      {brand}
                    </span>
                  ))}
                </div>

                {intlCheckoutUrl ? (
                  <a
                    href={intlCheckoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-primary text-white text-sm font-semibold hover:opacity-95 shadow-lg shadow-primary/20"
                  >
                    <ExternalLink size={16} />
                    <span>{t('intlPayBtn')}</span>
                  </a>
                ) : (
                  <div className="rounded-2xl bg-bg p-5 space-y-2 border border-black/6 dark:border-white/10">
                    <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold text-sm">
                      <AlertCircle size={18} />
                      <span>{t('intlSetupTitle')}</span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      {t('intlSetupDesc')}
                    </p>
                  </div>
                )}

                <p className="text-xs text-ink-muted text-center inline-flex items-center justify-center gap-1.5 w-full">
                  <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>{t('intlMethodsNote')}</span>
                </p>
              </>
            ) : (
              <>
                {mode === 'test' && configured && (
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
                      <span>{t('chargilySetupTitle')}</span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      {apiUnavailable ? t('intlAlgeriaUnavailable') : t('chargilySetupDesc')}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {dzPlans.map((plan) => {
                        const active = selectedPlan === plan.id;
                        const monthlyBase = dzPlans.find((p) => p.id === 'monthly')?.amountDzd ?? 800;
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
                        onClick={handleChargilyCheckout}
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
              </>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
