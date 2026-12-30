import { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, addDoc, deleteDoc, doc, orderBy, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { WorkoutHistory, WorkoutRoutine } from '../types';
import { computeStreak } from '../utils/cycle';
import { useApp } from '../contexts/AppContext';
import { playBeep } from '../utils/sounds';
import { motion, AnimatePresence } from 'motion/react';
import {
  Play,
  Pause,
  RotateCcw,
  Clock,
  Flame,
  ChevronRight,
  CheckCircle2,
  Music,
  Sparkles,
  Loader2,
  Award,
  Trash2,
  X,
  Footprints,
  HeartPulse,
  Zap,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip } from 'recharts';
import { generateTTS, generateWorkoutMusic, generateCustomWorkoutAI } from '../services/ai';
import RunningTracker from './RunningTracker';

interface Props {
  user: User;
}

interface ActiveWorkoutModel {
  id: string;
  title: string;
  category: string;
  duration: number;
  calories: number;
  intensity: string;
  mood?: string;
  image?: string;
  gradient?: string;
  icon?: 'run' | 'pilates' | 'glutes';
  exercises: string[];
}

export default function Fitness({ user }: Props) {
  const { t, languageInfo } = useApp();

  const predefinedWorkouts: ActiveWorkoutModel[] = [
    {
      id: '1',
      title: t('workoutMorningYoga'),
      category: t('catFlexibility'),
      duration: 15,
      calories: 120,
      intensity: t('intLow'),
      mood: 'calm',
      image: 'https://picsum.photos/seed/yoga/800/400',
      exercises: [t('exSunSalutation'), t('exChildsPose'), t('exCobraStretch'), t('exDownwardDog')],
    },
    {
      id: '2',
      title: t('workoutHiitBurn'),
      category: t('catCardio'),
      duration: 30,
      calories: 450,
      intensity: t('intHigh'),
      mood: 'energetic',
      image: 'https://picsum.photos/seed/fitness/800/400',
      exercises: [t('exBurpees'), t('exMountainClimbers'), t('exSquatJumps'), t('exHighPlank')],
    },
    {
      id: '3',
      title: t('workoutCoreAbs'),
      category: t('catStrength'),
      duration: 20,
      calories: 200,
      intensity: t('intMedium'),
      mood: 'empowering',
      image: 'https://picsum.photos/seed/abs/800/400',
      exercises: [t('exCrunches'), t('exLegRaises'), t('exSidePlank'), t('exRussianTwist')],
    },
    {
      id: '4',
      title: t('workoutOutdoorRun'),
      category: t('catCardio'),
      duration: 30,
      calories: 320,
      intensity: t('intMedium'),
      mood: 'energetic',
      gradient: 'from-sky-500 via-cyan-500 to-teal-500',
      icon: 'run',
      exercises: [t('exWarmupWalk'), t('exEasyJog'), t('exFastInterval'), t('exCooldownStretch')],
    },
    {
      id: '5',
      title: t('workoutPilatesFlow'),
      category: t('catFlexibility'),
      duration: 25,
      calories: 170,
      intensity: t('intLow'),
      mood: 'calm',
      gradient: 'from-rose-400 via-pink-500 to-amber-400',
      icon: 'pilates',
      exercises: [t('exHundred'), t('exRollUp'), t('exGluteBridge'), t('exSwimming')],
    },
    {
      id: '6',
      title: t('workoutGlutesLegs'),
      category: t('catStrength'),
      duration: 25,
      calories: 260,
      intensity: t('intHigh'),
      mood: 'empowering',
      gradient: 'from-violet-500 via-purple-500 to-fuchsia-500',
      icon: 'glutes',
      exercises: [t('exSquats'), t('exLunges'), t('exDonkeyKicks'), t('exWallSit')],
    },
  ];

  const [customWorkouts, setCustomWorkouts] = useState<WorkoutRoutine[]>([]);
  const [history, setHistory] = useState<WorkoutHistory[]>([]);

  // Active HIIT Player state
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutModel | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [workDuration, setWorkDuration] = useState(45);
  const [restDuration, setRestDuration] = useState(15);
  const [phase, setPhase] = useState<'work' | 'rest'>('work');
  const [timeLeft, setTimeLeft] = useState(45);
  const [timerPaused, setTimerPaused] = useState(false);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);

  // AI Custom Workout Generator modal
  const [showGen, setShowGen] = useState(false);
  const [genDuration, setGenDuration] = useState(20);
  const [genLevel, setGenLevel] = useState('Intermediate');
  const [genEquip, setGenEquip] = useState('No equipment');
  const [genFocus, setGenFocus] = useState('Full body');
  const [genMood, setGenMood] = useState('energetic');
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    const wQ = query(collection(db, 'workouts'), where('userId', '==', user.uid), limit(25));
    const hQ = query(
      collection(db, 'workout_history'),
      where('userId', '==', user.uid),
      orderBy('date', 'desc'),
      limit(30)
    );
    const unsubW = onSnapshot(
      wQ,
      (snap) => setCustomWorkouts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as WorkoutRoutine))),
      (error) => handleFirestoreError(error, OperationType.LIST, 'workouts')
    );
    const unsubH = onSnapshot(
      hQ,
      (snap) => setHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() } as WorkoutHistory))),
      (error) => handleFirestoreError(error, OperationType.LIST, 'workout_history')
    );
    return () => {
      unsubW();
      unsubH();
    };
  }, [user.uid]);

  useEffect(() => {
    if (musicAudioRef.current) {
      musicAudioRef.current.volume = 0.2;
    }
  }, [musicUrl]);

  // HIIT countdown timer loop
  useEffect(() => {
    if (!isPlaying || timerPaused || !activeWorkout) return;
    const id = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 4 && prev > 1) {
          playBeep('tick');
        }
        if (prev <= 1) {
          if (phase === 'work') {
            if (currentStep < activeWorkout.exercises.length - 1) {
              playBeep('rest');
              setPhase('rest');
              return restDuration;
            }
            // Last exercise finished
            void completeWorkout(activeWorkout);
            return 0;
          } else {
            // Move to next exercise after rest
            const nextIdx = currentStep + 1;
            setCurrentStep(nextIdx);
            setPhase('work');
            playBeep('go');
            void speakInstruction(t('ttsNextExercise', { exercise: activeWorkout.exercises[nextIdx] }));
            return workDuration;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying, timerPaused, phase, currentStep, activeWorkout, workDuration, restDuration]);

  const speakInstruction = async (text: string) => {
    const audio = await generateTTS(text, languageInfo.name);
    if (audio) {
      new Audio(audio).play().catch(() => {});
    }
  };

  const completeWorkout = async (workout: ActiveWorkoutModel) => {
    playBeep('finish');
    setIsPlaying(false);
    setTimerPaused(false);
    try {
      await addDoc(collection(db, 'workout_history'), {
        userId: user.uid,
        workoutId: workout.id,
        title: workout.title.slice(0, 120),
        calories: workout.calories,
        duration: workout.duration,
        date: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'workout_history');
    }
    void speakInstruction(t('ttsCompleted', { title: workout.title, cal: workout.calories }));
  };

  const startWorkout = async (workout: ActiveWorkoutModel) => {
    setActiveWorkout(workout);
    setIsPlaying(true);
    setCurrentStep(0);
    setPhase('work');
    setTimeLeft(workDuration);
    setTimerPaused(false);
    setMusicUrl(null);
    playBeep('go');

    setIsGenerating(true);
    void speakInstruction(t('ttsWelcome', { name: user.displayName || '', title: workout.title }));
    const music = await generateWorkoutMusic(workout.mood || 'energetic');
    if (music) setMusicUrl(music);
    setIsGenerating(false);
  };

  const nextStep = () => {
    if (!activeWorkout) return;
    if (currentStep < activeWorkout.exercises.length - 1) {
      const nextIdx = currentStep + 1;
      setCurrentStep(nextIdx);
      setPhase('work');
      setTimeLeft(workDuration);
      playBeep('go');
      void speakInstruction(t('ttsNextExercise', { exercise: activeWorkout.exercises[nextIdx] }));
    } else {
      void completeWorkout(activeWorkout);
    }
  };

  const handleGenerateCustomWorkout = async () => {
    setGenLoading(true);
    setGenError(null);
    try {
      const result = await generateCustomWorkoutAI({
        duration: genDuration,
        level: genLevel,
        equipment: genEquip,
        focus: genFocus,
        mood: genMood,
        language: languageInfo.name,
      });
      await addDoc(collection(db, 'workouts'), {
        userId: user.uid,
        title: result.title.slice(0, 120),
        category: result.category.slice(0, 60),
        intensity: result.intensity.slice(0, 40),
        mood: result.mood.slice(0, 40),
        exercises: result.exercises.slice(0, 25),
        duration: result.duration,
        calories: result.calories,
        date: Date.now(),
      });
      setShowGen(false);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : t('errWorkoutGenerate'));
    } finally {
      setGenLoading(false);
    }
  };

  const deleteCustomWorkout = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'workouts', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workouts/${id}`);
    }
  };

  const streak = computeStreak(history.map((h) => h.date));
  const totalCalories = history.reduce((acc, h) => acc + h.calories, 0);
  const badges = [
    { id: 'first', label: t('badgeFirst'), emoji: '🌱', unlocked: history.length >= 1 },
    { id: 'streak3', label: t('badgeStreak3'), emoji: '🔥', unlocked: streak >= 3 },
    { id: 'burn1000', label: t('badgeBurn1000'), emoji: '⚡', unlocked: totalCalories >= 1000 },
    { id: 'ten', label: t('badgeTen'), emoji: '👑', unlocked: history.length >= 10 },
  ];

  const chartData = [...history]
    .slice(0, 7)
    .reverse()
    .map((h) => ({
      name: new Date(h.date).toLocaleDateString(languageInfo.locale, { day: 'numeric', month: 'short' }),
      calories: h.calories,
    }));

  if (isPlaying && activeWorkout) {
    const totalForPhase = phase === 'work' ? workDuration : restDuration;
    const pct = Math.max(0, Math.min(100, (timeLeft / Math.max(1, totalForPhase)) * 100));

    return (
      <div className="fixed inset-0 z-[80] bg-bg flex flex-col font-sans overflow-y-auto">
        <div className="absolute inset-x-0 -top-40 h-[500px] bg-primary/10 rounded-b-[100px] blur-3xl -z-10" />

        <header className="p-6 flex justify-between items-center">
          <button
            onClick={() => setIsPlaying(false)}
            className="text-xs font-black uppercase tracking-widest text-ink-muted hover:text-ink cursor-pointer"
          >
            {t('exitWorkout')}
          </button>
          <span className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest ${phase === 'work' ? 'bg-primary text-white' : 'bg-secondary text-white'}`}>
            {phase === 'work' ? t('workPhase') : t('restPhase')}
          </span>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-3xl mx-auto w-full gap-8">
          <div>
            <p className="text-[11px] text-ink-muted font-black uppercase tracking-[0.25em] mb-2">
              {t('exerciseOf', { current: currentStep + 1, total: activeWorkout.exercises.length })}
            </p>
            <h3 className="text-4xl md:text-6xl font-black tracking-tighter text-ink leading-tight">
              {activeWorkout.exercises[currentStep]}
            </h3>
          </div>

          {/* Animated circular HIIT countdown */}
          <div className="relative w-52 h-52 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" stroke="currentColor" strokeWidth="8" fill="none" className="text-gray-200 dark:text-white/10" />
              <circle
                cx="60"
                cy="60"
                r="52"
                stroke="currentColor"
                strokeWidth="8"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${(pct / 100) * 326.7} 326.7`}
                className={`${phase === 'work' ? 'text-primary' : 'text-secondary'} transition-all duration-700`}
              />
            </svg>
            <div className="absolute text-center">
              <p className="text-5xl font-black tabular-nums text-ink">{timeLeft}</p>
              <p className="text-[10px] font-black uppercase tracking-widest text-ink-muted">{t('sec')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => setTimerPaused((p) => !p)}
              className="px-6 py-3 rounded-2xl bg-surface shadow-sleek text-ink font-black text-xs uppercase tracking-widest flex items-center gap-2 cursor-pointer"
            >
              {timerPaused ? <><Play size={16} /> {t('resumeTimer')}</> : <><Pause size={16} /> {t('pauseTimer')}</>}
            </button>
            <button
              onClick={() => setTimeLeft(phase === 'work' ? workDuration : restDuration)}
              className="px-5 py-3 rounded-2xl bg-surface shadow-sleek text-ink-secondary font-black text-xs uppercase tracking-widest flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw size={16} /> {t('resetTimer')}
            </button>
            <div className={`px-5 py-3 rounded-2xl bg-surface shadow-sleek flex items-center gap-2 text-xs font-black uppercase tracking-widest ${musicUrl ? 'text-secondary' : 'text-ink-muted'}`}>
              <Music size={16} /> {musicUrl ? t('musicActive') : t('musicInactive')}
            </div>
          </div>
        </main>

        <footer className="p-8 w-full max-w-2xl mx-auto">
          <button
            onClick={nextStep}
            className="w-full py-6 bg-primary text-white rounded-[28px] font-black text-lg shadow-2xl shadow-primary/25 flex items-center justify-center gap-3 cursor-pointer"
          >
            {currentStep < activeWorkout.exercises.length - 1 ? t('nextExercise') : t('finishWorkout')}
            <ChevronRight size={24} />
          </button>

          <div className="mt-6 flex justify-center gap-1.5">
            {activeWorkout.exercises.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-500 ${
                  i === currentStep ? 'w-12 bg-primary' : i < currentStep ? 'w-4 bg-primary/30' : 'w-4 bg-gray-200 dark:bg-white/15'
                }`}
              />
            ))}
          </div>
          {musicUrl && <audio ref={musicAudioRef} src={musicUrl} autoPlay loop />}
        </footer>

        <AnimatePresence>
          {isGenerating && (
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              className="fixed bottom-28 left-0 right-0 flex justify-center pointer-events-none"
            >
              <div className="bg-surface/95 backdrop-blur-xl px-6 py-3 rounded-2xl shadow-sleek flex items-center gap-3">
                <Loader2 className="animate-spin text-secondary" size={16} />
                <span className="text-[10px] font-black uppercase tracking-widest text-ink-muted">{t('generatingAI')}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-20">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-ink">{t('fitnessTitle')}</h2>
          <p className="text-ink-secondary mt-2 font-medium">{t('fitnessSub')}</p>
        </div>
        <button
          onClick={() => setShowGen(true)}
          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-primary text-white font-black uppercase tracking-widest text-xs shadow-lg shadow-primary/20 cursor-pointer"
        >
          <Sparkles size={16} /> {t('createCustomWorkout')}
        </button>
      </header>

      {/* Mobile Running / Walking / Step Tracker */}
      <RunningTracker user={user} />

      {/* Streak, Badges & HIIT Timer Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card-sleek flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-ink-muted">{t('streakDays')}</p>
              <p className="text-4xl font-black text-primary tracking-tighter">{streak} 🔥</p>
            </div>
            <div className="text-end">
              <p className="text-[10px] font-black uppercase tracking-widest text-ink-muted">{t('totalSessions')}</p>
              <p className="text-3xl font-black text-ink tracking-tighter">{history.length}</p>
            </div>
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-ink-muted mb-2 flex items-center gap-1">
              <Award size={13} className="text-primary" /> {t('badgesTitle')}
            </p>
            <div className="flex flex-wrap gap-2">
              {badges.map((b) => (
                <span
                  key={b.id}
                  className={`px-3 py-1.5 rounded-full text-[10px] font-bold flex items-center gap-1 ${
                    b.unlocked ? 'bg-primary-soft text-primary' : 'bg-gray-100 dark:bg-white/5 text-ink-muted opacity-50'
                  }`}
                >
                  <span>{b.emoji}</span> {b.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="card-sleek space-y-4">
          <div className="sleek-title">
            <span className="sleek-dot"></span> {t('hiitTimerTitle')}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase text-ink-muted mb-1">{t('workSeconds')}</label>
              <input
                type="number"
                min={10}
                max={180}
                value={workDuration}
                onChange={(e) => setWorkDuration(Math.max(10, Math.min(180, Number(e.target.value) || 45)))}
                className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-white/5 font-black text-ink"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black uppercase text-ink-muted mb-1">{t('restSeconds')}</label>
              <input
                type="number"
                min={5}
                max={120}
                value={restDuration}
                onChange={(e) => setRestDuration(Math.max(5, Math.min(120, Number(e.target.value) || 15)))}
                className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-white/5 font-black text-ink"
              />
            </div>
          </div>
        </div>

        <div className="card-sleek flex flex-col">
          <div className="sleek-title mb-3">
            <span className="sleek-dot !bg-secondary"></span> {t('progressChart')}
          </div>
          {chartData.length > 0 ? (
            <div className="flex-1 min-h-[120px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#998B8D' }} />
                  <Tooltip />
                  <Bar dataKey="calories" fill="#FF7E67" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-ink-muted text-xs font-bold uppercase">
              {t('noData')}
            </div>
          )}
        </div>
      </div>

      {/* Custom AI Workouts */}
      {customWorkouts.length > 0 && (
        <div className="space-y-4">
          <div className="sleek-title">
            <span className="sleek-dot"></span> {t('customWorkouts')}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {customWorkouts.map((cw) => (
              <div key={cw.id} className="card-sleek flex flex-col gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="tag-sleek">{cw.category || t('catCustom')}</span>
                    <h3 className="text-2xl font-black text-ink mt-2 tracking-tight">{cw.title}</h3>
                  </div>
                  <button
                    onClick={() => cw.id && deleteCustomWorkout(cw.id)}
                    className="p-2 text-ink-muted hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-4 text-xs font-bold text-ink-secondary">
                  <span className="flex items-center gap-1"><Clock size={14} className="text-primary" /> {cw.duration} {t('min')}</span>
                  <span className="flex items-center gap-1"><Flame size={14} className="text-primary" /> {cw.calories} {t('unitKcal')}</span>
                  <span>{cw.intensity}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {cw.exercises.map((ex, i) => (
                    <span key={i} className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-gray-100 dark:bg-white/10 text-ink-secondary">{ex}</span>
                  ))}
                </div>
                <button
                  onClick={() =>
                    startWorkout({
                      id: cw.id || 'custom',
                      title: cw.title,
                      category: cw.category || t('catCustom'),
                      duration: cw.duration,
                      calories: cw.calories,
                      intensity: cw.intensity || t('intMedium'),
                      mood: cw.mood || 'energetic',
                      exercises: cw.exercises,
                    })
                  }
                  className="mt-auto w-full py-3.5 bg-primary text-white rounded-2xl font-black uppercase tracking-widest text-[11px] flex items-center justify-center gap-2 cursor-pointer"
                >
                  {t('startWorkout')} <Play size={14} fill="currentColor" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Predefined Workouts */}
      <div className="space-y-8">
        {predefinedWorkouts.map((workout) => (
          <motion.div
            key={workout.id}
            whileHover={{ y: -4 }}
            className="card-sleek !p-0 overflow-hidden flex flex-col md:flex-row group"
          >
            <div className="md:w-[42%] h-64 md:h-auto relative overflow-hidden">
              {workout.image ? (
                <img
                  src={workout.image}
                  className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105"
                  alt={workout.title}
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div
                  className={`w-full h-full bg-gradient-to-br ${workout.gradient || 'from-primary to-secondary'} flex flex-col items-center justify-center text-white p-8 transition-transform duration-700 group-hover:scale-105`}
                >
                  <div className="w-20 h-20 rounded-3xl bg-white/20 backdrop-blur-sm flex items-center justify-center mb-3 shadow-lg">
                    {workout.icon === 'run' ? (
                      <Footprints size={40} strokeWidth={1.8} />
                    ) : workout.icon === 'pilates' ? (
                      <HeartPulse size={40} strokeWidth={1.8} />
                    ) : (
                      <Zap size={40} strokeWidth={1.8} />
                    )}
                  </div>
                  <p className="text-xs font-bold uppercase tracking-widest opacity-90">{workout.duration} {t('min')} · {workout.calories} {t('unitKcal')}</p>
                </div>
              )}
              <div className="absolute top-5 start-5 sleek-title !bg-white/90 !text-primary px-3 py-1 rounded-full">
                <span className="sleek-dot"></span> {workout.category}
              </div>
            </div>

            <div className="flex-1 p-8 flex flex-col">
              <h3 className="text-3xl font-black text-ink mb-5 tracking-tighter">{workout.title}</h3>
              <div className="flex flex-wrap gap-6 mb-6">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 bg-primary-soft text-primary rounded-xl"><Clock size={18} /></div>
                  <div>
                    <p className="text-[9px] font-black text-ink-muted uppercase tracking-widest">{t('duration')}</p>
                    <p className="font-bold text-ink">{workout.duration} {t('min')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 bg-primary-soft text-primary rounded-xl"><Flame size={18} /></div>
                  <div>
                    <p className="text-[9px] font-black text-ink-muted uppercase tracking-widest">{t('calories')}</p>
                    <p className="font-bold text-ink">{workout.calories} {t('unitKcal')}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 bg-primary-soft text-primary rounded-xl"><CheckCircle2 size={18} /></div>
                  <div>
                    <p className="text-[9px] font-black text-ink-muted uppercase tracking-widest">{t('intensity')}</p>
                    <p className="font-bold text-ink">{workout.intensity}</p>
                  </div>
                </div>
              </div>
              <div className="mb-6">
                <p className="text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2.5">{t('program')}</p>
                <div className="flex flex-wrap gap-2">
                  {workout.exercises.map((ex) => (
                    <span key={ex} className="tag-sleek !bg-gray-100 dark:!bg-white/10 !text-ink-secondary">{ex}</span>
                  ))}
                </div>
              </div>
              <button
                onClick={() => startWorkout(workout)}
                className="mt-auto w-full md:w-max px-10 py-4 bg-primary text-white rounded-2xl font-black uppercase tracking-widest text-[11px] flex items-center justify-center gap-2 shadow-xl shadow-primary/25 cursor-pointer"
              >
                {t('startWorkout')} <Play size={15} fill="currentColor" />
              </button>
            </div>
          </motion.div>
        ))}
      </div>

      {/* AI Workout Generator Modal */}
      <AnimatePresence>
        {showGen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-surface p-7 rounded-[32px] w-full max-w-md shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="sleek-title"><span className="sleek-dot"></span> {t('aiWorkoutTitle')}</div>
                <button onClick={() => setShowGen(false)} className="text-ink-muted hover:text-ink cursor-pointer"><X size={18} /></button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-ink-muted uppercase mb-1">{t('aiWorkoutDuration')}</label>
                  <select value={genDuration} onChange={(e) => setGenDuration(Number(e.target.value))} className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold text-sm">
                    {[10, 15, 20, 30, 45].map((m) => <option key={m} value={m}>{m} {t('min')}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-ink-muted uppercase mb-1">{t('aiWorkoutLevel')}</label>
                  <select value={genLevel} onChange={(e) => setGenLevel(e.target.value)} className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold text-sm">
                    <option value="Beginner">{t('levelBeginner')}</option>
                    <option value="Intermediate">{t('levelIntermediate')}</option>
                    <option value="Advanced">{t('levelAdvanced')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-ink-muted uppercase mb-1">{t('aiWorkoutEquipment')}</label>
                  <select value={genEquip} onChange={(e) => setGenEquip(e.target.value)} className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold text-sm">
                    <option value="No equipment">{t('equipNone')}</option>
                    <option value="Dumbbells">{t('equipDumbbells')}</option>
                    <option value="Resistance band">{t('equipBand')}</option>
                    <option value="Yoga mat">{t('equipMat')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-ink-muted uppercase mb-1">{t('aiWorkoutFocus')}</label>
                  <select value={genFocus} onChange={(e) => setGenFocus(e.target.value)} className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold text-sm">
                    <option value="Full body">{t('focusFullBody')}</option>
                    <option value="Core & Abs">{t('focusCore')}</option>
                    <option value="Cardio HIIT">{t('focusCardio')}</option>
                    <option value="Yoga & Stretch">{t('focusYoga')}</option>
                    <option value="Glutes & Legs">{t('focusGlutes')}</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black text-ink-muted uppercase mb-1">{t('aiWorkoutMood')}</label>
                <select value={genMood} onChange={(e) => setGenMood(e.target.value)} className="w-full p-3 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold text-sm">
                  <option value="energetic">{t('moodEnergetic')}</option>
                  <option value="calm">{t('musicMoodCalm')}</option>
                  <option value="empowering">{t('moodEmpowering')}</option>
                </select>
              </div>
              {genError && <p className="text-xs font-bold text-red-500">{genError}</p>}
              <button
                disabled={genLoading}
                onClick={handleGenerateCustomWorkout}
                className="w-full py-4 bg-primary text-white rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {genLoading ? <><Loader2 className="animate-spin" size={16} /> {t('generatingAI')}</> : <><Sparkles size={16} /> {t('generateWorkoutBtn')}</>}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
