import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Moon,
  Sun,
  CalendarHeart,
  Dumbbell,
  Utensils,
  Wallet,
  Bell,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Minus,
  Volume2,
  ShieldCheck,
  Download,
  ArrowDown,
  Droplets,
  Lock,
  Smartphone,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { computeCycleStatus } from '../utils/cycle';
import { playBeep, playAlarmSound } from '../utils/sounds';
import LanguageSelector from './LanguageSelector';
import LegalModal, { LegalDocType } from './LegalModal';
import heroImg from '../assets/images/hero_vita_femme_1798303909711.jpg';
import fitnessImg from '../assets/images/preview_fitness_1798303910375.jpg';
import nutritionImg from '../assets/images/preview_nutrition_1798303910557.jpg';
import morningImg from '../assets/images/preview_morning_1798303909637.jpg';

interface Props {
  onSignIn: () => Promise<unknown>;
}

type PreviewTab = 'cycle' | 'fitness' | 'meals' | 'budget' | 'routines';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function ImageFrame({
  src,
  alt,
  className = '',
  fallbackIcon: FallbackIcon,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackIcon: typeof CalendarHeart;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-primary-soft to-secondary-soft text-primary ${className}`}
      >
        <FallbackIcon size={44} strokeWidth={1.5} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

export default function WelcomeLanding({ onSignIn }: Props) {
  const { t, darkMode, toggleDarkMode, formatMoney } = useApp();
  const [activeTab, setActiveTab] = useState<PreviewTab>('cycle');
  const [signingIn, setSigningIn] = useState(false);
  const [authErrorInfo, setAuthErrorInfo] = useState<{ code: string; host?: string } | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [legalDoc, setLegalDoc] = useState<LegalDocType>(null);

  // Interactive Cycle Preview state
  const [sampleDay, setSampleDay] = useState(11);
  const sampleStartDate = (() => {
    const d = new Date();
    d.setDate(d.getDate() - (sampleDay - 1));
    return d.toISOString().split('T')[0];
  })();
  const cycleStatus = computeCycleStatus({
    userId: 'preview',
    lastPeriodStart: sampleStartDate,
    cycleLength: 28,
    periodLength: 5,
    updatedAt: Date.now(),
  });
  const phaseMeta = {
    menstrual: { label: t('phaseMenstrual'), tip: t('phaseMenstrualTip'), food: t('cycleNutritionMenstrual') },
    follicular: { label: t('phaseFollicular'), tip: t('phaseFollicularTip'), food: t('cycleNutritionFollicular') },
    ovulation: { label: t('phaseOvulation'), tip: t('phaseOvulationTip'), food: t('cycleNutritionOvulation') },
    luteal: { label: t('phaseLuteal'), tip: t('phaseLutealTip'), food: t('cycleNutritionLuteal') },
  }[cycleStatus.phase];

  // Interactive Mini HIIT Timer state
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerPhase, setTimerPhase] = useState<'work' | 'rest'>('work');
  const [timerLeft, setTimerLeft] = useState(20);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerLeft((prev) => {
        if (prev <= 1) {
          if (timerPhase === 'work') {
            playBeep('rest');
            setTimerPhase('rest');
            return 10;
          }
          playBeep('go');
          setTimerPhase('work');
          return 20;
        }
        if (prev <= 4) playBeep('tick');
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerPhase]);

  // Interactive Meals & Hydration state
  const [sampleWater, setSampleWater] = useState(1250);
  const waterGoal = 2000;
  const waterPct = Math.min(100, Math.round((sampleWater / waterGoal) * 100));

  // Interactive Budget & Goal state
  const [sampleSaved, setSampleSaved] = useState(640);
  const sampleTarget = 1200;
  const goalPct = Math.min(100, Math.round((sampleSaved / sampleTarget) * 100));

  // Interactive Alarms state
  const [alarm1On, setAlarm1On] = useState(true);
  const [alarm2On, setAlarm2On] = useState(false);

  // PWA install prompt listener
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') setInstallPrompt(null);
  };

  const handleGoogleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthErrorInfo(null);
    try {
      await onSignIn();
    } catch (err: unknown) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
          ? (err as { code: string }).code
          : '';
      if (code === 'auth/unauthorized-domain' && typeof window !== 'undefined') {
        setAuthErrorInfo({ code, host: window.location.hostname });
      } else {
        setAuthErrorInfo({ code });
      }
    } finally {
      setSigningIn(false);
    }
  };

  const authErrorMessage = (() => {
    if (!authErrorInfo) return null;
    const { code, host } = authErrorInfo;
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return t('signInPopupClosed');
    }
    if (code === 'auth/popup-blocked') {
      return t('signInPopupBlocked');
    }
    if (code === 'auth/unauthorized-domain' && host) {
      return `${t('signInError')} (${code}: ${host})`;
    }
    return code ? `${t('signInError')} (${code})` : t('signInError');
  })();
  const isAuthSoftWarning =
    authErrorInfo?.code === 'auth/popup-closed-by-user' ||
    authErrorInfo?.code === 'auth/cancelled-popup-request';

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const tabs: { id: PreviewTab; label: string; icon: typeof CalendarHeart }[] = [
    { id: 'cycle', label: t('previewTabCycle'), icon: CalendarHeart },
    { id: 'fitness', label: t('previewTabFitness'), icon: Dumbbell },
    { id: 'meals', label: t('previewTabMeals'), icon: Utensils },
    { id: 'budget', label: t('previewTabBudget'), icon: Wallet },
    { id: 'routines', label: t('previewTabRoutines'), icon: Bell },
  ];

  const totalDuration = timerPhase === 'work' ? 20 : 10;
  const timerDash = (timerLeft / totalDuration) * 282.7;

  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col">
      {/* Strict 3-zone Top Bar */}
      <header className="sticky top-0 z-40 h-16 bg-bg/92 backdrop-blur-md border-b border-black/6 dark:border-white/10">
        <div className="max-w-6xl mx-auto h-full px-5 md:px-8 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-extrabold tracking-tight text-primary whitespace-nowrap shrink-0"
          >
            VITA-FEMME
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-ink-secondary">
            <button
              type="button"
              onClick={() => scrollToSection('preview')}
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('navPreview')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('modules')}
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('navModules')}
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('privacy')}
              className="hover:text-ink transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('navPrivacy')}
            </button>
          </nav>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="px-5 py-2.5 rounded-full bg-primary text-white text-sm font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {t('startExperience')}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split Section */}
        <section className="max-w-6xl mx-auto px-5 md:px-8 pt-10 pb-16 md:pt-14 md:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex items-center gap-3 mb-7">
                <LanguageSelector variant="pill" />
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  aria-label={darkMode ? t('lightMode') : t('darkMode')}
                  className="p-2.5 rounded-full bg-surface border border-black/8 dark:border-white/12 text-ink hover:border-primary/40 transition-colors cursor-pointer"
                >
                  {darkMode ? <Sun size={16} className="text-amber-400" /> : <Moon size={16} />}
                </button>
              </div>

              <h1
                className="font-bold tracking-tight text-sky-600 dark:text-sky-300 leading-[1.1] max-w-xl"
                style={{ fontSize: 'clamp(2.15rem, 4.1vw, 3.4rem)', textWrap: 'balance' }}
              >
                {t('heroHeadline')}
              </h1>

              <p className="mt-6 text-base md:text-lg text-ink-secondary leading-relaxed max-w-xl">
                {t('heroBody')}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-2xl bg-gray-900 dark:bg-primary text-white text-sm font-semibold shadow-lg hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <img
                    src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/pwa/google.svg"
                    className="w-5 h-5 bg-white rounded-full p-0.5 shrink-0"
                    alt="Google"
                    referrerPolicy="no-referrer"
                  />
                  {signingIn ? t('loading') : t('heroPrimaryCta')}
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('preview')}
                  className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-ink hover:text-primary transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('heroSecondaryCta')}
                  <ArrowDown size={15} />
                </button>
              </div>

              {installPrompt && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={handleInstall}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <Download size={15} />
                    {t('installPC')}
                  </button>
                </div>
              )}

              {authErrorMessage && (
                <p
                  role="alert"
                  className={`mt-4 text-sm font-medium ${
                    isAuthSoftWarning
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {authErrorMessage}
                </p>
              )}

              <p className="mt-8 text-xs md:text-sm text-ink-muted font-medium">
                {t('heroFacts')}
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] md:min-h-[420px] rounded-[32px] overflow-hidden shadow-sleek bg-surface">
                <ImageFrame
                  src={heroImg}
                  alt="Calm morning wellness routine with tea, water, and a journal"
                  fallbackIcon={CalendarHeart}
                  className="w-full h-full"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Discovery Preview */}
        <section
          id="preview"
          className="border-t border-black/6 dark:border-white/10 py-16 md:py-24 bg-surface/60"
        >
          <div className="max-w-6xl mx-auto px-5 md:px-8">
            <div className="max-w-2xl">
              <h2
                className="text-2xl md:text-4xl font-bold tracking-tight text-ink"
                style={{ textWrap: 'balance' }}
              >
                {t('previewSectionTitle')}
              </h2>
              <p className="mt-3 text-base text-ink-secondary leading-relaxed">
                {t('previewSectionSub')}
              </p>
            </div>

            {/* Interactive Segmented Control */}
            <div
              role="tablist"
              aria-label={t('previewSectionTitle')}
              className="mt-8 inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-bg border border-black/6 dark:border-white/10"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-surface text-primary shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <tab.icon size={16} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Single-elevation interactive preview panel */}
            <div className="mt-6 rounded-[32px] bg-surface p-6 md:p-10 shadow-sleek border border-black/5 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-5 mb-7 border-b border-black/6 dark:border-white/10">
                <span className="text-xs font-medium text-ink-muted">
                  {t('previewSampleNote')}
                </span>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={signingIn}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {t('heroPrimaryCta')}
                </button>
              </div>

              <AnimatePresence mode="wait">
                {activeTab === 'cycle' && (
                  <motion.div
                    key="cycle"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
                  >
                    <div className="md:col-span-5 flex flex-col items-center">
                      <div className="relative w-44 h-44 flex items-center justify-center">
                        <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                          <circle
                            cx="60"
                            cy="60"
                            r="50"
                            stroke="currentColor"
                            strokeWidth="10"
                            fill="none"
                            className="text-black/6 dark:text-white/10"
                          />
                          <circle
                            cx="60"
                            cy="60"
                            r="50"
                            stroke="currentColor"
                            strokeWidth="10"
                            fill="none"
                            strokeLinecap="round"
                            strokeDasharray={`${(cycleStatus.progressPercent / 100) * 314.16} 314.16`}
                            className="text-primary transition-all duration-300"
                          />
                        </svg>
                        <div className="absolute text-center tabular-nums">
                          <p className="text-4xl font-bold text-ink">{cycleStatus.day}</p>
                          <p className="text-xs text-ink-muted font-medium">/ {cycleStatus.cycleLength}</p>
                        </div>
                      </div>
                      <label className="mt-5 w-full max-w-xs text-center">
                        <span className="block text-xs font-medium text-ink-secondary mb-2">
                          {t('previewCycleSliderLabel')}
                        </span>
                        <input
                          type="range"
                          min={1}
                          max={28}
                          value={sampleDay}
                          onChange={(e) => setSampleDay(Number(e.target.value))}
                          className="w-full accent-primary cursor-pointer"
                        />
                      </label>
                    </div>

                    <div className="md:col-span-7 space-y-6">
                      <div>
                        <p className="text-xs font-semibold text-primary">
                          {cycleStatus.daysUntilNext === 0
                            ? t('periodNow')
                            : t('nextPeriod', { days: cycleStatus.daysUntilNext })}
                        </p>
                        <h3 className="mt-1 text-2xl font-bold text-ink">{phaseMeta.label}</h3>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-black/6 dark:border-white/10">
                        <div>
                          <h4 className="text-sm font-semibold text-ink mb-1.5">
                            {t('cycleTipFitness')}
                          </h4>
                          <p className="text-sm text-ink-secondary leading-relaxed">{phaseMeta.tip}</p>
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-ink mb-1.5">
                            {t('cycleTipNutrition')}
                          </h4>
                          <p className="text-sm text-ink-secondary leading-relaxed">{phaseMeta.food}</p>
                        </div>
                      </div>

                      <p className="text-xs text-ink-muted pt-3 border-t border-black/6 dark:border-white/10">
                        {t('previewCycleSampleMood')}
                      </p>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'fitness' && (
                  <motion.div
                    key="fitness"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
                  >
                    <div className="md:col-span-5 flex flex-col items-center">
                      <div className="relative w-44 h-44 flex items-center justify-center">
                        <svg className="w-full h-full -rotate-90" viewBox="0 0 110 110">
                          <circle
                            cx="55"
                            cy="55"
                            r="45"
                            stroke="currentColor"
                            strokeWidth="9"
                            fill="none"
                            className="text-black/6 dark:text-white/10"
                          />
                          <circle
                            cx="55"
                            cy="55"
                            r="45"
                            stroke="currentColor"
                            strokeWidth="9"
                            fill="none"
                            strokeLinecap="round"
                            strokeDasharray={`${timerDash} 282.7`}
                            className={timerPhase === 'work' ? 'text-primary transition-all duration-300' : 'text-secondary transition-all duration-300'}
                          />
                        </svg>
                        <div className="absolute text-center tabular-nums">
                          <p className="text-4xl font-bold text-ink">{timerLeft}s</p>
                          <p className={`text-xs font-semibold ${timerPhase === 'work' ? 'text-primary' : 'text-secondary'}`}>
                            {timerPhase === 'work' ? t('workPhase') : t('restPhase')}
                          </p>
                        </div>
                      </div>
                      <div className="mt-5 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (!timerRunning) playBeep('go');
                            setTimerRunning((r) => !r);
                          }}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold cursor-pointer"
                        >
                          {timerRunning ? <Pause size={16} /> : <Play size={16} />}
                          {timerRunning ? t('pauseTimer') : t('startWorkout')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTimerRunning(false);
                            setTimerPhase('work');
                            setTimerLeft(20);
                          }}
                          aria-label={t('resetTimer')}
                          className="p-2.5 rounded-xl bg-bg text-ink hover:text-primary cursor-pointer"
                        >
                          <RotateCcw size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="md:col-span-7 space-y-4">
                      <h3 className="text-2xl font-bold text-ink">{t('previewFitnessTitle')}</h3>
                      <p className="text-sm md:text-base text-ink-secondary leading-relaxed">
                        {t('previewFitnessDesc')}
                      </p>
                      <div className="pt-4 border-t border-black/6 dark:border-white/10">
                        <p className="text-sm font-medium text-ink tabular-nums">
                          {t('previewFitnessStreak')}
                        </p>
                        <div className="mt-3 grid grid-cols-7 gap-2 max-w-sm">
                          {[t('dayMon'), t('dayTue'), t('dayWed'), t('dayThu'), t('dayFri'), t('daySat'), t('daySun')].map((d, i) => (
                            <div
                              key={`${d}-${i}`}
                              className={`h-9 rounded-xl flex items-center justify-center text-xs font-semibold ${
                                i < 5
                                  ? 'bg-primary-soft text-primary'
                                  : 'bg-bg text-ink-muted'
                              }`}
                            >
                              {d}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'meals' && (
                  <motion.div
                    key="meals"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
                  >
                    <div className="md:col-span-5 space-y-5">
                      <div className="flex items-end justify-between">
                        <div className="flex items-center gap-2.5">
                          <Droplets className="text-secondary" size={26} />
                          <span className="text-4xl font-bold text-ink tabular-nums">
                            {(sampleWater / 1000).toFixed(2)} L
                          </span>
                        </div>
                        <span className="text-sm font-semibold text-secondary tabular-nums">
                          {waterPct}%
                        </span>
                      </div>
                      <div className="h-3.5 bg-bg rounded-full overflow-hidden">
                        <div
                          className="h-full bg-secondary rounded-full transition-all duration-300"
                          style={{ width: `${waterPct}%` }}
                        />
                      </div>
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => setSampleWater((w) => Math.max(0, w - 250))}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-bg text-ink text-sm font-semibold hover:opacity-90 cursor-pointer"
                        >
                          <Minus size={15} /> {t('removeWater')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSampleWater((w) => Math.min(3500, w + 250))}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-secondary text-white text-sm font-semibold hover:opacity-95 cursor-pointer"
                        >
                          <Plus size={15} /> {t('addWater')}
                        </button>
                      </div>
                    </div>

                    <div className="md:col-span-7 space-y-4">
                      <h3 className="text-2xl font-bold text-ink">{t('previewMealsTitle')}</h3>
                      <p className="text-sm md:text-base text-ink-secondary leading-relaxed">
                        {t('previewMealsDesc')}
                      </p>
                      <p className="pt-4 border-t border-black/6 dark:border-white/10 text-sm text-ink-secondary leading-relaxed">
                        {t('previewMealsSamplePlan')}
                      </p>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'budget' && (
                  <motion.div
                    key="budget"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
                  >
                    <div className="md:col-span-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-base font-bold text-ink">
                          {t('previewBudgetGoalName')}
                        </span>
                        <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {goalPct}%
                        </span>
                      </div>
                      <div className="h-3.5 bg-bg rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                          style={{ width: `${goalPct}%` }}
                        />
                      </div>
                      <p className="text-sm font-medium text-ink-secondary tabular-nums">
                        {formatMoney(sampleSaved)} / {formatMoney(sampleTarget)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSampleSaved((s) => (s >= sampleTarget ? 640 : Math.min(sampleTarget, s + 120)))}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:opacity-95 cursor-pointer"
                      >
                        {t('previewBudgetDepositBtn')} (+{formatMoney(120)})
                      </button>
                    </div>

                    <div className="md:col-span-7 space-y-4">
                      <h3 className="text-2xl font-bold text-ink">{t('previewBudgetTitle')}</h3>
                      <p className="text-sm md:text-base text-ink-secondary leading-relaxed">
                        {t('previewBudgetDesc')}
                      </p>
                      <div className="pt-4 border-t border-black/6 dark:border-white/10 grid grid-cols-3 gap-4 tabular-nums">
                        <div>
                          <p className="text-xs text-ink-muted">{t('income')}</p>
                          <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                            {formatMoney(2800)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-ink-muted">{t('expenses')}</p>
                          <p className="text-lg font-bold text-ink">{formatMoney(1560)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-ink-muted">{t('totalSavings')}</p>
                          <p className="text-lg font-bold text-primary">{formatMoney(sampleSaved)}</p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}

                {activeTab === 'routines' && (
                  <motion.div
                    key="routines"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18 }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
                  >
                    <div className="md:col-span-6 space-y-4">
                      {[
                        {
                          time: '07:00',
                          label: t('previewAlarm1'),
                          active: alarm1On,
                          toggle: () => setAlarm1On((v) => !v),
                          sound: 'chime' as const,
                          days: t('previewDaysMWF'),
                        },
                        {
                          time: '21:30',
                          label: t('previewAlarm2'),
                          active: alarm2On,
                          toggle: () => setAlarm2On((v) => !v),
                          sound: 'zen' as const,
                          days: t('previewDaysDaily'),
                        },
                      ].map((alarm) => (
                        <div
                          key={alarm.time}
                          className="flex items-center justify-between gap-4 py-4 border-b border-black/6 dark:border-white/10 last:border-b-0"
                        >
                          <div>
                            <p className="text-2xl font-bold text-ink tabular-nums leading-none">
                              {alarm.time}
                            </p>
                            <p className="mt-1.5 text-sm text-ink-secondary">
                              {alarm.label} · {alarm.days}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => playAlarmSound(alarm.sound)}
                              aria-label={t('previewSound')}
                              className="p-2.5 rounded-xl bg-bg text-ink-secondary hover:text-primary cursor-pointer"
                            >
                              <Volume2 size={17} />
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={alarm.active}
                              onClick={alarm.toggle}
                              className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer ${
                                alarm.active ? 'bg-primary' : 'bg-gray-300 dark:bg-white/20'
                              }`}
                            >
                              <span
                                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                  alarm.active ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="md:col-span-6 space-y-3">
                      <h3 className="text-2xl font-bold text-ink">{t('previewRoutinesTitle')}</h3>
                      <p className="text-sm md:text-base text-ink-secondary leading-relaxed">
                        {t('previewRoutinesDesc')}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* Visual Editorial Gallery */}
        <section id="modules" className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-24">
          <h2
            className="text-2xl md:text-4xl font-bold tracking-tight text-ink max-w-xl"
            style={{ textWrap: 'balance' }}
          >
            {t('galleryTitle')}
          </h2>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              { img: fitnessImg, title: t('gallery1Title'), desc: t('gallery1Desc'), icon: Dumbbell },
              { img: nutritionImg, title: t('gallery2Title'), desc: t('gallery2Desc'), icon: Utensils },
              { img: morningImg, title: t('gallery3Title'), desc: t('gallery3Desc'), icon: Bell },
            ].map((item) => (
              <article key={item.title} className="flex flex-col">
                <div className="aspect-[4/3] rounded-[24px] overflow-hidden bg-surface shadow-sleek">
                  <ImageFrame
                    src={item.img}
                    alt={item.title}
                    fallbackIcon={item.icon}
                    className="w-full h-full"
                  />
                </div>
                <h3 className="mt-5 text-lg font-bold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm text-ink-secondary leading-relaxed">{item.desc}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Privacy & Trust + Final Conversion */}
        <section id="privacy" className="border-t border-black/6 dark:border-white/10 py-16 md:py-24">
          <div className="max-w-6xl mx-auto px-5 md:px-8">
            <h2
              className="text-2xl md:text-4xl font-bold tracking-tight text-ink max-w-xl"
              style={{ textWrap: 'balance' }}
            >
              {t('privacyTitle')}
            </h2>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8 pb-14 border-b border-black/6 dark:border-white/10">
              {[
                { icon: Lock, title: t('privacy1Title'), desc: t('privacy1Desc') },
                { icon: ShieldCheck, title: t('privacy2Title'), desc: t('privacy2Desc') },
                { icon: Smartphone, title: t('privacy3Title'), desc: t('privacy3Desc') },
              ].map((item) => (
                <div key={item.title} className="space-y-2.5">
                  <item.icon size={22} className="text-primary" />
                  <h3 className="text-base font-bold text-ink">{item.title}</h3>
                  <p className="text-sm text-ink-secondary leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-14 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div className="max-w-xl">
                <h3 className="text-2xl md:text-3xl font-bold tracking-tight text-ink">
                  {t('ctaBandTitle')}
                </h3>
                <p className="mt-2 text-base text-ink-secondary">{t('ctaBandSub')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-3 px-7 py-3.5 rounded-2xl bg-primary text-white text-sm font-semibold shadow-lg shadow-primary/20 hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {signingIn ? t('loading') : t('heroPrimaryCta')}
                </button>
                {installPrompt && (
                  <button
                    type="button"
                    onClick={handleInstall}
                    className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-surface border border-black/10 dark:border-white/15 text-ink text-sm font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <Download size={16} />
                    {t('installPC')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-black/6 dark:border-white/10 py-8">
        <div className="max-w-6xl mx-auto px-5 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-ink-muted">
          <span>{t('copyrightReserved', { year: new Date().getFullYear() })}</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="hover:text-ink underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
            >
              {t('legalPrivacyTitle')}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="hover:text-ink underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
            >
              {t('legalTermsTitle')}
            </button>
          </div>
        </div>
      </footer>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
