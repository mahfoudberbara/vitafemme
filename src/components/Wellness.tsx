import { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { doc, getDoc, setDoc, collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { CycleSettings, WellnessLog, MoodId } from '../types';
import { computeCycleStatus } from '../utils/cycle';
import { useApp } from '../contexts/AppContext';
import { motion, AnimatePresence } from 'motion/react';
import { CalendarHeart, Moon, Zap, Sparkles, Utensils, Dumbbell, Check, Settings2, Wind, ListChecks, Calculator } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import BreathingCoach from './BreathingCoach';
import DailyHabits from './DailyHabits';
import HealthCalculators from './HealthCalculators';

export type WellnessTool = 'cycle' | 'breathing' | 'habits' | 'calculators';

interface Props {
  user: User;
  initialTool?: WellnessTool;
}

const MOODS: { id: MoodId; emoji: string; key: string }[] = [
  { id: 'radiant', emoji: '✨', key: 'moodRadiant' },
  { id: 'calm', emoji: '😌', key: 'moodCalm' },
  { id: 'tired', emoji: '😴', key: 'moodTired' },
  { id: 'stressed', emoji: '😮‍💨', key: 'moodStressed' },
  { id: 'sensitive', emoji: '💗', key: 'moodSensitive' },
];

export default function Wellness({ user, initialTool = 'cycle' }: Props) {
  const { t, languageInfo } = useApp();
  const todayStr = new Date().toISOString().split('T')[0];

  const [tool, setTool] = useState<WellnessTool>(initialTool);
  useEffect(() => {
    setTool(initialTool);
  }, [initialTool]);

  const [cycle, setCycle] = useState<CycleSettings | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [lastPeriodStart, setLastPeriodStart] = useState(todayStr);
  const [cycleLength, setCycleLength] = useState(28);
  const [periodLength, setPeriodLength] = useState(5);

  const [logs, setLogs] = useState<WellnessLog[]>([]);
  const [mood, setMood] = useState<MoodId>('calm');
  const [energy, setEnergy] = useState(3);
  const [stress, setStress] = useState(2);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [note, setNote] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    const loadCycle = async () => {
      try {
        const snap = await getDoc(doc(db, 'cycles', user.uid));
        if (snap.exists()) {
          const data = snap.data() as CycleSettings;
          setCycle(data);
          setLastPeriodStart(data.lastPeriodStart);
          setCycleLength(data.cycleLength);
          setPeriodLength(data.periodLength);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `cycles/${user.uid}`);
      }
    };
    loadCycle();

    const q = query(
      collection(db, 'wellness_logs'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc'),
      limit(14)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as WellnessLog));
        setLogs(list);
        const todayLog = list.find((l) => l.date === todayStr);
        if (todayLog) {
          setMood(todayLog.mood);
          setEnergy(todayLog.energy);
          setStress(todayLog.stress);
          setSleepHours(todayLog.sleepHours);
          setNote(todayLog.note || '');
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'wellness_logs');
      }
    );
    return unsub;
  }, [user.uid, todayStr]);

  const saveCycle = async () => {
    const clampedCycle = Math.min(45, Math.max(21, Math.round(cycleLength)));
    const clampedPeriod = Math.min(10, Math.max(2, Math.round(periodLength)));
    const payload: CycleSettings = {
      userId: user.uid,
      lastPeriodStart,
      cycleLength: clampedCycle,
      periodLength: clampedPeriod,
      updatedAt: Date.now(),
    };
    try {
      await setDoc(doc(db, 'cycles', user.uid), payload);
      setCycle(payload);
      setShowConfig(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `cycles/${user.uid}`);
    }
  };

  const saveJournal = async () => {
    const docId = `${user.uid}_${todayStr}`;
    const payload: WellnessLog = {
      userId: user.uid,
      date: todayStr,
      mood,
      energy: Math.min(5, Math.max(1, Math.round(energy))),
      stress: Math.min(5, Math.max(1, Math.round(stress))),
      sleepHours: Math.min(16, Math.max(0, Number(sleepHours) || 0)),
      note: note.trim().slice(0, 500),
    };
    try {
      await setDoc(doc(db, 'wellness_logs', docId), payload);
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `wellness_logs/${docId}`);
    }
  };

  const status = cycle ? computeCycleStatus(cycle) : null;

  const phaseMeta = status
    ? {
        menstrual: { label: t('phaseMenstrual'), tip: t('phaseMenstrualTip'), food: t('cycleNutritionMenstrual'), color: 'text-rose-500 bg-rose-50 dark:bg-rose-500/15' },
        follicular: { label: t('phaseFollicular'), tip: t('phaseFollicularTip'), food: t('cycleNutritionFollicular'), color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/15' },
        ovulation: { label: t('phaseOvulation'), tip: t('phaseOvulationTip'), food: t('cycleNutritionOvulation'), color: 'text-amber-600 bg-amber-50 dark:bg-amber-500/15' },
        luteal: { label: t('phaseLuteal'), tip: t('phaseLutealTip'), food: t('cycleNutritionLuteal'), color: 'text-indigo-500 bg-indigo-50 dark:bg-indigo-500/15' },
      }[status.phase]
    : null;

  const chartData = [...logs]
    .slice(0, 7)
    .reverse()
    .map((l) => ({
      day: new Date(`${l.date}T00:00:00`).toLocaleDateString(languageInfo.locale, { weekday: 'short' }),
      energy: l.energy,
      sleep: l.sleepHours,
    }));

  return (
    <div className="space-y-8 pb-16">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-ink">{t('wellnessTitle')}</h2>
          <p className="text-ink-secondary mt-2 font-medium">{t('wellnessSub')}</p>
        </div>
        {tool === 'cycle' && (
          <button
            onClick={() => setShowConfig(true)}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-primary text-white font-bold text-xs uppercase tracking-widest shadow-lg shadow-primary/20 hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Settings2 size={16} />
            {t('configureCycle')}
          </button>
        )}
      </header>

      {/* Tool switcher */}
      <div className="flex items-center gap-1 p-1.5 rounded-2xl bg-white/80 dark:bg-white/5 border border-black/5 dark:border-white/10 overflow-x-auto">
        {([
          { id: 'cycle', label: t('wellnessTabCycle'), icon: CalendarHeart },
          { id: 'breathing', label: t('wellnessTabBreathing'), icon: Wind },
          { id: 'habits', label: t('wellnessTabHabits'), icon: ListChecks },
          { id: 'calculators', label: t('wellnessTabCalculators'), icon: Calculator },
        ] as { id: WellnessTool; label: string; icon: typeof CalendarHeart }[]).map((tabItem) => (
          <button
            key={tabItem.id}
            type="button"
            onClick={() => setTool(tabItem.id)}
            className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex-1 ${
              tool === tabItem.id
                ? 'bg-primary text-white shadow-sm'
                : 'text-ink-secondary hover:text-ink hover:bg-gray-50 dark:hover:bg-white/5'
            }`}
          >
            <tabItem.icon size={16} />
            <span>{tabItem.label}</span>
          </button>
        ))}
      </div>

      {tool === 'breathing' && <BreathingCoach userId={user.uid} />}
      {tool === 'habits' && <DailyHabits userId={user.uid} />}
      {tool === 'calculators' && <HealthCalculators />}

      {tool === 'cycle' && (<>
      {/* Cycle Phase Card */}
      <div className="card-sleek !p-7 md:!p-9">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="sleek-title">
            <span className="sleek-dot"></span> {t('cycleTracker')}
          </div>
          {phaseMeta && (
            <span className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider ${phaseMeta.color}`}>
              {phaseMeta.label}
            </span>
          )}
        </div>

        {status && phaseMeta ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
            <div className="flex flex-col items-center justify-center">
              <div className="relative w-40 h-40 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="52" stroke="currentColor" strokeWidth="10" fill="none" className="text-gray-100 dark:text-white/10" />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    stroke="currentColor"
                    strokeWidth="10"
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${(status.progressPercent / 100) * 326.7} 326.7`}
                    className="text-primary transition-all duration-700"
                  />
                </svg>
                <div className="absolute text-center">
                  <p className="text-3xl font-black text-ink tracking-tighter">{status.day}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">/ {status.cycleLength}</p>
                </div>
              </div>
              <p className="text-xs font-bold text-primary mt-3">
                {status.daysUntilNext === 0 ? t('periodNow') : t('nextPeriod', { days: status.daysUntilNext })}
              </p>
            </div>

            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-3xl bg-primary-soft space-y-2">
                <div className="flex items-center gap-2 text-primary font-black text-[11px] uppercase tracking-wider">
                  <Dumbbell size={16} /> {t('cycleTipFitness')}
                </div>
                <p className="text-sm font-medium text-ink leading-relaxed">{phaseMeta.tip}</p>
              </div>
              <div className="p-5 rounded-3xl bg-secondary-soft space-y-2">
                <div className="flex items-center gap-2 text-secondary font-black text-[11px] uppercase tracking-wider">
                  <Utensils size={16} /> {t('cycleTipNutrition')}
                </div>
                <p className="text-sm font-medium text-ink leading-relaxed">{phaseMeta.food}</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center space-y-4">
            <CalendarHeart size={44} className="mx-auto text-primary/50" />
            <p className="text-sm font-semibold text-ink-secondary">{t('cardWellnessSetup')}</p>
            <button
              onClick={() => setShowConfig(true)}
              className="px-6 py-3 rounded-2xl bg-primary text-white text-xs font-black uppercase tracking-widest cursor-pointer"
            >
              {t('configureCycle')}
            </button>
          </div>
        )}
      </div>

      {/* Daily Mood, Energy, Stress & Sleep Journal */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="card-sleek !p-7 space-y-6">
          <div className="sleek-title">
            <span className="sleek-dot"></span> {t('dailyJournal')}
          </div>

          <div>
            <p className="text-xs font-bold text-ink-muted uppercase tracking-wider mb-3">{t('moodQuestion')}</p>
            <div className="grid grid-cols-5 gap-2">
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMood(m.id)}
                  className={`flex flex-col items-center gap-1.5 py-3 px-1 rounded-2xl transition-all cursor-pointer border ${
                    mood === m.id
                      ? 'bg-primary-soft border-primary text-primary scale-105'
                      : 'bg-gray-50 dark:bg-white/5 border-transparent text-ink-secondary hover:bg-gray-100 dark:hover:bg-white/10'
                  }`}
                >
                  <span className="text-2xl">{m.emoji}</span>
                  <span className="text-[10px] font-bold truncate max-w-full">{t(m.key)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-ink-muted">
                <span className="flex items-center gap-1"><Zap size={13} className="text-amber-500" /> {t('energyLevel')}</span>
                <span className="text-ink font-black">{energy}/5</span>
              </div>
              <input type="range" min={1} max={5} value={energy} onChange={(e) => setEnergy(Number(e.target.value))} className="w-full accent-primary" />
            </div>

            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-ink-muted">
                <span className="flex items-center gap-1"><Sparkles size={13} className="text-rose-400" /> {t('stressLevel')}</span>
                <span className="text-ink font-black">{stress}/5</span>
              </div>
              <input type="range" min={1} max={5} value={stress} onChange={(e) => setStress(Number(e.target.value))} className="w-full accent-primary" />
            </div>

            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-ink-muted">
                <span className="flex items-center gap-1"><Moon size={13} className="text-indigo-400" /> {t('sleepHours')}</span>
                <span className="text-ink font-black">{sleepHours}h</span>
              </div>
              <input type="range" min={0} max={14} step={0.5} value={sleepHours} onChange={(e) => setSleepHours(Number(e.target.value))} className="w-full accent-primary" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink-muted uppercase tracking-wider mb-2">{t('gratitudeNote')}</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('gratitudePlaceholder')}
              maxLength={500}
              className="w-full p-4 rounded-2xl bg-gray-50 dark:bg-white/5 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-primary min-h-[88px]"
            />
          </div>

          <button
            onClick={saveJournal}
            className="w-full py-4 rounded-2xl bg-primary text-white font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20 hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
          >
            {savedBanner ? <><Check size={16} /> {t('journalSaved')}</> : t('save')}
          </button>
        </div>

        {/* 7-Day Trend Chart */}
        <div className="card-sleek !p-7 flex flex-col">
          <div className="sleek-title mb-6">
            <span className="sleek-dot"></span> {t('wellnessTrend')}
          </div>
          {chartData.length > 0 ? (
            <div className="flex-1 min-h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#998B8D' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#998B8D' }} />
                  <Tooltip />
                  <Bar dataKey="sleep" name={t('sleepHours')} fill="#5AAFE6" radius={[8, 8, 0, 0]} />
                  <Bar dataKey="energy" name={t('energyLevel')} fill="#FF7E67" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-center text-ink-muted text-xs font-bold uppercase tracking-widest min-h-[240px]">
              {t('logMoodPrompt')}
            </div>
          )}
        </div>
      </div>
      </>)}

      {/* Config Modal */}
      <AnimatePresence>
        {showConfig && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface p-8 rounded-[32px] w-full max-w-sm shadow-2xl space-y-5"
            >
              <div className="sleek-title">
                <span className="sleek-dot"></span> {t('configureCycle')}
              </div>
              <div>
                <label className="block text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2">
                  {t('lastPeriodStart')}
                </label>
                <input
                  type="date"
                  value={lastPeriodStart}
                  onChange={(e) => setLastPeriodStart(e.target.value)}
                  className="w-full p-4 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2">
                    {t('cycleLengthLabel')}
                  </label>
                  <input
                    type="number"
                    min={21}
                    max={45}
                    value={cycleLength}
                    onChange={(e) => setCycleLength(Number(e.target.value))}
                    className="w-full p-4 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2">
                    {t('periodLengthLabel')}
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={periodLength}
                    onChange={(e) => setPeriodLength(Number(e.target.value))}
                    className="w-full p-4 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowConfig(false)} className="flex-1 py-3.5 text-ink-muted font-black uppercase text-xs cursor-pointer">
                  {t('cancel')}
                </button>
                <button onClick={saveCycle} className="flex-1 py-3.5 bg-primary text-white rounded-2xl font-black uppercase text-xs shadow-lg shadow-primary/20 cursor-pointer">
                  {t('save')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
