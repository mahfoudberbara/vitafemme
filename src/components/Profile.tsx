import { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, limit } from 'firebase/firestore';
import { db, logout, handleFirestoreError, OperationType } from '../services/firebase';
import { BudgetEntry, WorkoutHistory } from '../types';
import { CURRENCIES } from '../i18n/languages';
import { useApp } from '../contexts/AppContext';
import LanguageSelector from './LanguageSelector';
import LegalModal, { LegalDocType } from './LegalModal';
import PremiumModal from './PremiumModal';
import AdminAnalytics from './AdminAnalytics';
import { isSiteAdminUser } from '../services/analytics';
import { verifyChargilyCheckout, fetchEntitlements, AccountEntitlements } from '../services/payments';
import { motion } from 'motion/react';
import { Medal, Zap, Wallet, Dumbbell, Download, LogOut, Sun, Moon, Globe, CreditCard, CheckCircle2, AlertCircle } from 'lucide-react';

interface Props {
  user: User;
}

export default function Profile({ user }: Props) {
  const { t, formatMoney, currency, setCurrency, darkMode, toggleDarkMode, languageInfo } = useApp();
  const [budgetEntries, setBudgetEntries] = useState<BudgetEntry[]>([]);
  const [workoutHistory, setWorkoutHistory] = useState<WorkoutHistory[]>([]);
  const [deferredPrompt, setDeferredPrompt] = useState<{ prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);
  const [premiumOpen, setPremiumOpen] = useState(false);
  const [paymentBanner, setPaymentBanner] = useState<{ kind: 'success' | 'cancelled' | 'error'; text: string } | null>(null);
  const [entitlements, setEntitlements] = useState<AccountEntitlements | null>(null);

  useEffect(() => {
    fetchEntitlements()
      .then((data) => setEntitlements(data))
      .catch(() => {});
  }, [user.uid]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentState = params.get('payment');
    if (!paymentState) return;
    if (paymentState === 'cancelled') {
      setPaymentBanner({ kind: 'cancelled', text: t('chargilyCancelled') });
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }
    if (paymentState === 'success') {
      const checkoutId = params.get('checkout_id') || sessionStorage.getItem('vf_last_chargily_checkout') || '';
      if (!checkoutId) {
        window.history.replaceState({}, '', window.location.pathname);
        return;
      }
      verifyChargilyCheckout(checkoutId)
        .then((res) => {
          if (res.status === 'paid') {
            setPaymentBanner({ kind: 'success', text: t('chargilyVerifiedPaid') });
            sessionStorage.removeItem('vf_last_chargily_checkout');
            fetchEntitlements()
              .then((data) => setEntitlements(data))
              .catch(() => {});
          } else {
            setPaymentBanner({ kind: 'cancelled', text: t('chargilyCancelled') });
          }
        })
        .catch((err) => {
          setPaymentBanner({
            kind: 'error',
            text: err instanceof Error ? err.message : t('errPaymentVerify'),
          });
        })
        .finally(() => {
          window.history.replaceState({}, '', window.location.pathname);
        });
    }
  }, [t]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as unknown as { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> });
    };
    window.addEventListener('beforeinstallprompt', handler);

    const bQ = query(collection(db, 'budgets'), where('userId', '==', user.uid), limit(200));
    const wQ = query(collection(db, 'workout_history'), where('userId', '==', user.uid), limit(200));

    const unsubB = onSnapshot(
      bQ,
      (snap) => setBudgetEntries(snap.docs.map((d) => d.data() as BudgetEntry)),
      (error) => handleFirestoreError(error, OperationType.LIST, 'budgets')
    );
    const unsubW = onSnapshot(
      wQ,
      (snap) => setWorkoutHistory(snap.docs.map((d) => d.data() as WorkoutHistory)),
      (error) => handleFirestoreError(error, OperationType.LIST, 'workout_history')
    );

    return () => {
      unsubB();
      unsubW();
      window.removeEventListener('beforeinstallprompt', handler);
    };
  }, [user.uid]);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const totalExpense = budgetEntries.filter((e) => e.type === 'expense').reduce((acc, curr) => acc + curr.amount, 0);
  const totalIncome = budgetEntries.filter((e) => e.type === 'income').reduce((acc, curr) => acc + curr.amount, 0);
  const totalCalories = workoutHistory.reduce((acc, curr) => acc + curr.calories, 0);
  const totalMinutes = workoutHistory.reduce((acc, curr) => acc + curr.duration, 0);
  const workoutCount = workoutHistory.length;

  return (
    <div className="space-y-10 pb-16">
      <header className="flex flex-col items-center text-center space-y-5">
        <div className="relative">
          <img
            src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`}
            className="w-36 h-36 rounded-[52px] border-4 border-surface shadow-sleek object-cover"
            alt={t('navProfile')}
            referrerPolicy="no-referrer"
          />
          <div className="absolute -bottom-2 -end-2 bg-secondary text-white p-3 rounded-2xl shadow-lg">
            <Medal size={22} />
          </div>
        </div>
        <div>
          <h2 className="text-3xl md:text-4xl font-extrabold text-ink tracking-tighter">{user.displayName}</h2>
          <p className="text-ink-muted font-bold uppercase tracking-[0.25em] text-xs mt-1.5 italic">{t('eliteMember')}</p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {deferredPrompt && (
            <motion.button
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={handleInstallClick}
              className="flex items-center gap-2.5 px-7 py-3.5 bg-primary text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/20 cursor-pointer"
            >
              <Download size={18} />
              {t('installPC')}
            </motion.button>
          )}
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={logout}
            className="flex items-center gap-2.5 px-7 py-3.5 bg-surface text-red-500 border border-red-100 dark:border-red-500/30 rounded-2xl font-black uppercase tracking-widest text-xs shadow-sleek hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut size={16} />
            {t('logout')}
          </motion.button>
        </div>
      </header>

      {paymentBanner && (
        <div
          role="status"
          className={`flex items-center gap-3 rounded-2xl px-5 py-4 text-sm font-semibold ${
            paymentBanner.kind === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
          }`}
        >
          {paymentBanner.kind === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{paymentBanner.text}</span>
        </div>
      )}

      {/* International & Algeria Premium Card */}
      <div className="card-sleek !p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="sleek-title">
              <CreditCard size={14} className="text-primary" /> {t('intlPayTitle')}
            </div>
            {entitlements && (
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-lg ${
                  entitlements.isPremium
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-primary-soft text-primary'
                }`}
              >
                {entitlements.isPremium ? t('planPremiumActive') : t('planFreeBadge')}
              </span>
            )}
          </div>
          <p className="text-sm text-ink-secondary">{t('intlPaySub')}</p>
          {entitlements && (
            <p className="text-xs font-medium text-ink-muted tabular-nums">
              {entitlements.isPremium
                ? t('aiQuotaUnlimited')
                : t('aiQuotaRemaining', {
                    remaining: entitlements.aiRemainingToday,
                    limit: entitlements.aiDailyLimit,
                  })}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setPremiumOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-primary text-white text-xs font-black uppercase tracking-wider shadow-lg shadow-primary/20 whitespace-nowrap cursor-pointer shrink-0"
        >
          <CreditCard size={16} />
          {t('chargilyUpgradeBtn')}
        </button>
      </div>

      {/* Owner-only Visitor Analytics */}
      {isSiteAdminUser(user) && <AdminAnalytics />}

      {/* Preferences: Language, Currency, Dark Mode */}
      <div className="card-sleek !p-8 space-y-6">
        <div className="sleek-title">
          <span className="sleek-dot"></span> <Globe size={14} /> {t('preferences')}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-ink-muted">{t('languageLabel')}</label>
            <LanguageSelector variant="full" />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-ink-muted">{t('currencyLabel')}</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-4 py-3.5 rounded-2xl bg-gray-50 dark:bg-[#2F2527] text-sm font-bold text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-ink-muted">{t('themeLabel')}</label>
            <button
              onClick={toggleDarkMode}
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl bg-gray-50 dark:bg-[#2F2527] hover:bg-gray-100 dark:hover:bg-[#3A2E30] text-sm font-bold text-ink cursor-pointer"
            >
              <span>{darkMode ? t('darkMode') : t('lightMode')}</span>
              {darkMode ? <Moon size={18} className="text-primary" /> : <Sun size={18} className="text-amber-500" />}
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div whileHover={{ scale: 1.02 }} className="card-sleek flex flex-col items-center text-center p-8 bg-primary-soft">
          <div className="w-14 h-14 rounded-3xl bg-primary text-white flex items-center justify-center mb-4 shadow-lg shadow-primary/20">
            <Zap size={28} />
          </div>
          <p className="text-3xl font-black text-ink tracking-tighter">{totalCalories.toLocaleString()}</p>
          <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mt-1.5">{t('caloriesBurned')}</p>
        </motion.div>

        <motion.div whileHover={{ scale: 1.02 }} className="card-sleek flex flex-col items-center text-center p-8">
          <div className="w-14 h-14 rounded-3xl bg-secondary-soft text-secondary flex items-center justify-center mb-4">
            <Dumbbell size={28} />
          </div>
          <p className="text-3xl font-black text-ink tracking-tighter">{workoutCount}</p>
          <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mt-1.5">{t('workoutsDone')}</p>
        </motion.div>

        <motion.div whileHover={{ scale: 1.02 }} className="card-sleek flex flex-col items-center text-center p-8 bg-emerald-50 dark:bg-emerald-500/15">
          <div className="w-14 h-14 rounded-3xl bg-emerald-500 text-white flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
            <Wallet size={28} />
          </div>
          <p className="text-3xl font-black text-ink tracking-tighter">{formatMoney(totalIncome - totalExpense)}</p>
          <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mt-1.5">{t('totalSavings')}</p>
        </motion.div>
      </div>

      {/* Detailed Stats + Creator Credit */}
      <div className="card-sleek !p-8 space-y-8">
        <div className="flex justify-between items-center">
          <div className="sleek-title">
            <span className="sleek-dot"></span> {t('detailedStats')}
          </div>
          <span className="tag-sleek">{t('last30Days')}</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          <div>
            <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mb-1.5">{t('sportTime')}</p>
            <p className="text-2xl font-black text-ink">{totalMinutes} <span className="text-xs font-bold text-ink-muted">{t('min')}</span></p>
          </div>
          <div>
            <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mb-1.5">{t('totalIncome')}</p>
            <p className="text-2xl font-black text-emerald-600">{formatMoney(totalIncome)}</p>
          </div>
          <div>
            <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mb-1.5">{t('totalExpenses')}</p>
            <p className="text-2xl font-black text-primary">{formatMoney(totalExpense)}</p>
          </div>
          <div>
            <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mb-1.5">{t('memberSince')}</p>
            <p className="text-2xl font-black text-ink">
              {new Date(user.metadata.creationTime || Date.now()).toLocaleDateString(languageInfo.locale, { month: 'short', year: 'numeric' })}
            </p>
          </div>
        </div>

        <div className="pt-8 border-t border-black/5 dark:border-white/10 text-center">
          <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2">{t('creatorLabel')}</p>
          <p className="text-xl font-black text-primary tracking-tighter uppercase italic">Berbara Mahfoudh</p>
          <p className="text-xs text-ink-muted font-medium mt-2">{t('copyrightReserved', { year: new Date().getFullYear() })}</p>
          <div className="mt-4 flex items-center justify-center gap-4 text-xs text-ink-muted">
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="hover:text-ink hover:underline underline-offset-4 cursor-pointer"
            >
              {t('legalPrivacyTitle')}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="hover:text-ink hover:underline underline-offset-4 cursor-pointer"
            >
              {t('legalTermsTitle')}
            </button>
          </div>
        </div>
      </div>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
      <PremiumModal open={premiumOpen} onClose={() => setPremiumOpen(false)} />
    </div>
  );
}
