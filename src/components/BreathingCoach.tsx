import { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Wind } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { playBeep } from '../utils/sounds';

type PatternId = 'calm478' | 'box4444' | 'balance55';

interface PhaseSpec {
  key: 'breathInhale' | 'breathHold' | 'breathExhale';
  seconds: number;
  scale: number;
}

interface PatternSpec {
  id: PatternId;
  titleKey: string;
  descKey: string;
  cadence: string;
  phases: PhaseSpec[];
}

const PATTERNS: PatternSpec[] = [
  {
    id: 'calm478',
    titleKey: 'breathPattern478',
    descKey: 'breathPattern478Desc',
    cadence: '4 · 7 · 8',
    phases: [
      { key: 'breathInhale', seconds: 4, scale: 1.18 },
      { key: 'breathHold', seconds: 7, scale: 1.18 },
      { key: 'breathExhale', seconds: 8, scale: 0.86 },
    ],
  },
  {
    id: 'box4444',
    titleKey: 'breathPatternBox',
    descKey: 'breathPatternBoxDesc',
    cadence: '4 · 4 · 4 · 4',
    phases: [
      { key: 'breathInhale', seconds: 4, scale: 1.16 },
      { key: 'breathHold', seconds: 4, scale: 1.16 },
      { key: 'breathExhale', seconds: 4, scale: 0.86 },
      { key: 'breathHold', seconds: 4, scale: 0.86 },
    ],
  },
  {
    id: 'balance55',
    titleKey: 'breathPatternCoherent',
    descKey: 'breathPatternCoherentDesc',
    cadence: '5 · 5',
    phases: [
      { key: 'breathInhale', seconds: 5, scale: 1.16 },
      { key: 'breathExhale', seconds: 5, scale: 0.86 },
    ],
  },
];

const ROUND_OPTIONS = [3, 5, 8];

interface Props {
  userId: string;
}

export default function BreathingCoach({ userId }: Props) {
  const { t } = useApp();
  const storageKey = `vf_breath_sessions_${userId}`;

  const [patternId, setPatternId] = useState<PatternId>('calm478');
  const [totalRounds, setTotalRounds] = useState(5);
  const [soundOn, setSoundOn] = useState(true);
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [round, setRound] = useState(1);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PATTERNS[0].phases[0].seconds);
  const [sessionsCount, setSessionsCount] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(storageKey) || '0') || 0;
    } catch {
      return 0;
    }
  });

  const soundRef = useRef(soundOn);
  soundRef.current = soundOn;

  const pattern = PATTERNS.find((p) => p.id === patternId) || PATTERNS[0];
  const currentPhase = pattern.phases[phaseIdx] || pattern.phases[0];

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey) || '0') || 0;
      setSessionsCount(saved);
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  const resetToPattern = (nextPatternId: PatternId) => {
    const next = PATTERNS.find((p) => p.id === nextPatternId) || PATTERNS[0];
    setRunning(false);
    setCompleted(false);
    setPatternId(nextPatternId);
    setRound(1);
    setPhaseIdx(0);
    setSecondsLeft(next.phases[0].seconds);
  };

  const handleToggle = () => {
    if (completed) {
      setRound(1);
      setPhaseIdx(0);
      setSecondsLeft(pattern.phases[0].seconds);
      setCompleted(false);
      setRunning(true);
      if (soundRef.current) playBeep('go');
      return;
    }
    const next = !running;
    setRunning(next);
    if (next && soundRef.current) {
      playBeep('go');
    }
  };

  const handleReset = () => {
    setRunning(false);
    setCompleted(false);
    setRound(1);
    setPhaseIdx(0);
    setSecondsLeft(pattern.phases[0].seconds);
  };

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;

        const nextPhaseIdx = phaseIdx + 1;
        if (nextPhaseIdx < pattern.phases.length) {
          setPhaseIdx(nextPhaseIdx);
          if (soundRef.current) {
            const pKey = pattern.phases[nextPhaseIdx].key;
            playBeep(pKey === 'breathExhale' ? 'rest' : 'tick');
          }
          return pattern.phases[nextPhaseIdx].seconds;
        }

        if (round < totalRounds) {
          setRound((r) => r + 1);
          setPhaseIdx(0);
          if (soundRef.current) playBeep('go');
          return pattern.phases[0].seconds;
        }

        setRunning(false);
        setCompleted(true);
        if (soundRef.current) playBeep('finish');
        setSessionsCount((c) => {
          const updated = c + 1;
          try {
            localStorage.setItem(storageKey, String(updated));
          } catch {
            // ignore storage errors
          }
          return updated;
        });
        return 0;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [running, phaseIdx, round, totalRounds, pattern, storageKey]);

  const activeScale = running ? currentPhase.scale : 1;
  const phaseLabel = completed ? t('breathDoneTitle') : running ? t(currentPhase.key) : t('breathReady');
  const transitionMs = running ? currentPhase.seconds * 1000 : 400;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Pattern selector & round settings */}
      <div className="lg:col-span-5 card-sleek !p-6 md:!p-8 flex flex-col gap-6">
        <div>
          <div className="flex items-center gap-2 text-primary font-semibold text-sm">
            <Wind size={18} />
            <span>{t('breathTitle')}</span>
          </div>
          <p className="text-ink-secondary text-sm mt-2 leading-relaxed">{t('breathSub')}</p>
        </div>

        <div className="divide-y divide-black/5 dark:divide-white/10">
          {PATTERNS.map((spec) => {
            const isActive = spec.id === patternId;
            return (
              <button
                key={spec.id}
                type="button"
                onClick={() => resetToPattern(spec.id)}
                className={`w-full text-start py-4 first:pt-2 last:pb-2 min-h-[44px] transition-colors cursor-pointer flex items-start justify-between gap-4 ${
                  isActive ? 'text-primary' : 'text-ink hover:text-primary'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm leading-snug">{t(spec.titleKey)}</p>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">{t(spec.descKey)}</p>
                </div>
                <span className={`text-xs tabular-nums whitespace-nowrap shrink-0 pt-0.5 ${isActive ? 'font-bold text-primary' : 'text-ink-muted'}`}>
                  {spec.cadence}
                </span>
              </button>
            );
          })}
        </div>

        <div className="pt-4 border-t border-black/5 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-ink-muted">{t('breathRoundsLabel')}</span>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-gray-100 dark:bg-white/5">
              {ROUND_OPTIONS.map((count) => (
                <button
                  key={count}
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setTotalRounds(count);
                    setRound(1);
                  }}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-50 ${
                    totalRounds === count
                      ? 'bg-surface text-primary shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            aria-label={soundOn ? t('breathSoundOn') : t('breathSoundOff')}
            className="min-h-[44px] inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-ink-secondary hover:text-primary hover:bg-primary-soft/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{soundOn ? t('breathSoundOn') : t('breathSoundOff')}</span>
          </button>
        </div>

        <p className="text-xs text-ink-muted tabular-nums">
          {t('breathSessionsCompleted', { count: sessionsCount })}
        </p>
      </div>

      {/* Right: Interactive Breathing Pacer */}
      <div className="lg:col-span-7 card-sleek !p-8 flex flex-col items-center justify-between gap-8 min-h-[380px]">
        <div className="text-center">
          <p className="text-xs font-medium text-ink-muted tabular-nums">
            {t('breathRoundCounter', { current: Math.min(round, totalRounds), total: totalRounds })}
            {' · '}
            {pattern.cadence}s
          </p>
        </div>

        <div className="relative w-56 h-56 flex items-center justify-center">
          <div
            className="w-40 h-40 rounded-full bg-primary/15 dark:bg-primary/20 motion-reduce:transform-none flex items-center justify-center"
            style={{
              transform: `scale(${activeScale})`,
              transition: `transform ${transitionMs}ms ease-in-out`,
            }}
          >
            <div className="w-28 h-28 rounded-full bg-primary text-white flex flex-col items-center justify-center shadow-lg shadow-primary/25">
              <span className="text-4xl font-bold tabular-nums leading-none">
                {completed ? '✓' : secondsLeft}
              </span>
              <span className="text-[11px] font-medium mt-1.5 opacity-95 px-2 text-center leading-tight">
                {phaseLabel}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full max-w-sm">
          <button
            type="button"
            onClick={handleToggle}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-primary text-white font-semibold text-sm shadow-lg shadow-primary/20 hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            {running ? <Pause size={17} /> : <Play size={17} />}
            <span>{running ? t('pauseTimer') : completed ? t('breathRestart') : t('startWorkout')}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label={t('resetTimer')}
            className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-2xl bg-gray-100 dark:bg-white/10 text-ink hover:text-primary transition-colors cursor-pointer"
          >
            <RotateCcw size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
