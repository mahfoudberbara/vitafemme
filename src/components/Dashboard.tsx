import { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, orderBy, limit, doc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { BudgetEntry, WorkoutHistory, CycleSettings, WaterLog } from '../types';
import { computeCycleStatus, computeStreak } from '../utils/cycle';
import { useApp } from '../contexts/AppContext';
import { motion } from 'motion/react';
import {
  Bell,
  Wallet,
  Dumbbell,
  Utensils,
  CalendarHeart,
  ChevronRight,
  TrendingUp,
  Award,
  Wind,
} from 'lucide-react';

interface Props {
  user: User;
  setActiveTab: (tab: 'dashboard' | 'wellness' | 'budget' | 'fitness' | 'nutrition' | 'alarms' | 'profile') => void;
  openWellnessTool?: (tool: 'cycle' | 'breathing' | 'habits' | 'calculators') => void;
}

export default function Dashboard({ user, setActiveTab, openWellnessTool }: Props) {
  const { t, formatMoney, languageInfo } = useApp();
  const [budgetEntries, setBudgetEntries] = useState<BudgetEntry[]>([]);
  const [workoutHistory, setWorkoutHistory] = useState<WorkoutHistory[]>([]);
  const [cycle, setCycle] = useState<CycleSettings | null>(null);
  const [waterMl, setWaterMl] = useState(0);
  const firstName = user.displayName?.split(' ')[0] || t('memberFallback');
  const todayStr = new Date().toISOString().split('T')[0];

  useEffect(() => {
    const bQ = query(collection(db, 'budgets'), where('userId', '==', user.uid), limit(100));
    const wQ = query(
      collection(db, 'workout_history'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc'),
      limit(15)
    );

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
    const unsubC = onSnapshot(
      doc(db, 'cycles', user.uid),
      (snap) => {
        if (snap.exists()) setCycle(snap.data() as CycleSettings);
      },
      (error) => handleFirestoreError(error, OperationType.GET, `cycles/${user.uid}`)
    );
    const unsubWater = onSnapshot(
      doc(db, 'water_logs', `${user.uid}_${todayStr}`),
      (snap) => {
        if (snap.exists()) setWaterMl((snap.data() as WaterLog).amountMl || 0);
        else setWaterMl(0);
      },
      (error) => handleFirestoreError(error, OperationType.GET, `water_logs/${user.uid}_${todayStr}`)
    );

    return () => {
      unsubB();
      unsubW();
      unsubC();
      unsubWater();
    };
  }, [user.uid, todayStr]);

  const totalExpense = budgetEntries.filter((e) => e.type === 'expense').reduce((a, c) => a + c.amount, 0);
  const totalCalories = workoutHistory.slice(0, 5).reduce((a, c) => a + c.calories, 0);
  const streak = computeStreak(workoutHistory.map((h) => h.date));
  const weekAgo = Date.now() - 7 * 86400000;
  const weeklyWorkouts = workoutHistory.filter((h) => h.date >= weekAgo).length;

  const cycleStatus = cycle ? computeCycleStatus(cycle) : null;
  const phaseLabel = cycleStatus
    ? t(`phase${cycleStatus.phase.charAt(0).toUpperCase() + cycleStatus.phase.slice(1)}`)
    : '';

  const cards = [
    {
      title: t('cardWellnessTitle'),
      icon: CalendarHeart,
      color: 'bg-rose-50 dark:bg-rose-500/15 text-rose-500',
      tab: 'wellness' as const,
      desc: cycleStatus ? t('cardWellnessPhase', { day: cycleStatus.day, phase: phaseLabel }) : t('cardWellnessSetup'),
    },
    {
      title: t('cardFitnessTitle'),
      icon: Dumbbell,
      color: 'bg-secondary-soft text-secondary',
      tab: 'fitness' as const,
      desc: totalCalories > 0 ? t('cardFitnessDesc', { cal: totalCalories }) : t('cardFitnessEmpty'),
    },
    {
      title: t('cardNutritionTitle'),
      icon: Utensils,
      color: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600',
      tab: 'nutrition' as const,
      desc: t('cardNutritionDesc', { liters: (waterMl / 1000).toFixed(2) }),
    },
    {
      title: t('cardBudgetTitle'),
      icon: Wallet,
      color: 'bg-primary-soft text-primary',
      tab: 'budget' as const,
      desc: t('cardBudgetDesc', { amount: formatMoney(totalExpense) }),
    },
    {
      title: t('cardAlarmsTitle'),
      icon: Bell,
      color: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600',
      tab: 'alarms' as const,
      desc: t('cardAlarmsDesc'),
    },
    {
      title: t('cardToolkitTitle'),
      icon: Wind,
      color: 'bg-sky-50 dark:bg-sky-500/15 text-sky-600',
      tab: 'wellness' as const,
      tool: 'breathing' as const,
      desc: t('cardToolkitDesc'),
    },
  ];

  return (
    <div className="space-y-8 pb-16">
      <header className="flex justify-between items-center pb-2">
        <div>
          <h1 className="text-2xl font-extrabold text-primary tracking-tighter uppercase">VITA-FEMME</h1>
          <p className="text-ink-muted text-xs font-semibold uppercase tracking-wider mt-1">
            {new Date().toLocaleDateString(languageInfo.locale, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
        <button onClick={() => setActiveTab('profile')} className="hidden md:flex items-center gap-3 cursor-pointer">
          <div className="text-end">
            <p className="text-sm font-bold text-ink">{user.displayName}</p>
            <p className="text-[10px] text-ink-muted uppercase font-black tracking-widest leading-none">{t('premium')}</p>
          </div>
          <img
            src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`}
            className="w-10 h-10 rounded-2xl border-2 border-primary-soft"
            alt={t('navProfile')}
            referrerPolicy="no-referrer"
          />
        </button>
      </header>

      <header className="py-2">
        <h2 className="text-3xl md:text-4xl font-bold text-ink tracking-tight">{t('greeting', { name: firstName })}</h2>
        <p className="text-ink-secondary mt-2 text-base md:text-lg font-medium">{t('greetingSub')}</p>
      </header>

      {/* Main Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {cards.map((card, idx) => (
          <motion.button
            key={card.title}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.06 }}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => {
              if ('tool' in card && card.tool && openWellnessTool) {
                openWellnessTool(card.tool);
              } else {
                setActiveTab(card.tab);
              }
            }}
            className="card-sleek flex flex-col items-start text-start group cursor-pointer"
          >
            <div className="sleek-title mb-4">
              <span className="sleek-dot"></span> {card.title}
            </div>
            <div className="flex items-center gap-4 w-full">
              <div className={`p-4 rounded-[20px] ${card.color} transition-all group-hover:scale-105 shrink-0`}>
                <card.icon size={26} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-ink font-bold text-base leading-snug">{card.desc}</p>
                <div className="mt-2 flex items-center gap-1 text-primary font-bold text-[11px] uppercase tracking-widest">
                  {t('manage')} <ChevronRight size={13} />
                </div>
              </div>
            </div>
          </motion.button>
        ))}
      </div>

      {/* Weekly Performance */}
      <div className="card-sleek !p-7 flex flex-col md:flex-row items-center gap-6">
        <div className="w-20 h-20 rounded-full bg-secondary-soft flex items-center justify-center text-secondary shrink-0">
          <Award size={40} />
        </div>
        <div className="text-center md:text-start">
          <h4 className="text-xl font-bold text-ink mb-1">{t('weeklyPerformance')}</h4>
          <p className="text-ink-secondary text-sm leading-relaxed max-w-lg">
            {t('weeklyPerformanceDesc', { count: weeklyWorkouts, streak })}
          </p>
        </div>
        <button
          onClick={() => setActiveTab('fitness')}
          className="md:ms-auto px-7 py-3.5 bg-primary text-white rounded-2xl font-bold text-xs uppercase tracking-widest shadow-lg shadow-primary/20 whitespace-nowrap cursor-pointer"
        >
          {t('seeProgress')}
        </button>
      </div>

      {/* Recent Activity List */}
      <div className="space-y-4">
        <div className="flex justify-between items-end">
          <div className="sleek-title">
            <span className="sleek-dot"></span> {t('recentActivity')}
          </div>
          <button onClick={() => setActiveTab('fitness')} className="text-[10px] font-black uppercase tracking-widest text-primary hover:underline cursor-pointer">
            {t('viewAll')}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {workoutHistory.slice(0, 5).length > 0 ? (
            workoutHistory.slice(0, 5).map((history, idx) => (
              <motion.div
                key={history.id || idx}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="card-sleek !p-5 flex items-center justify-between"
              >
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 rounded-2xl bg-primary-soft text-primary flex items-center justify-center">
                    <TrendingUp size={20} />
                  </div>
                  <div>
                    <p className="font-bold text-ink leading-tight">{history.title}</p>
                    <p className="text-[10px] font-bold text-ink-muted uppercase tracking-widest mt-1">
                      {new Date(history.date).toLocaleDateString(languageInfo.locale, { day: 'numeric', month: 'short' })} • {history.duration} {t('min')}
                    </p>
                  </div>
                </div>
                <div className="text-end">
                  <p className="font-black text-ink">+{history.calories} {t('unitKcal')}</p>
                  <p className="text-[9px] font-black text-emerald-500 uppercase tracking-widest">{t('completed')}</p>
                </div>
              </motion.div>
            ))
          ) : (
            <div className="py-10 text-center text-ink-muted font-bold uppercase tracking-widest text-[10px] border-2 border-dashed border-gray-200 dark:border-white/10 rounded-[28px]">
              {t('noRecentActivity')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
