import { useState, useEffect, useRef, useCallback } from 'react';
import { User } from 'firebase/auth';
import { addDoc, collection } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { useApp } from '../contexts/AppContext';
import { playBeep } from '../utils/sounds';
import { Play, Pause, Square, RotateCcw, Footprints, MapPin, Timer, Flame, Gauge, Check } from 'lucide-react';

type ActivityMode = 'run' | 'jog' | 'walk';

interface ModeConfig {
  id: ActivityMode;
  labelKey: string;
  strideMeters: number;
  kcalPerKm: number;
}

const MODES: ModeConfig[] = [
  { id: 'run', labelKey: 'runModeRunning', strideMeters: 0.95, kcalPerKm: 62 },
  { id: 'jog', labelKey: 'runModeJogging', strideMeters: 0.82, kcalPerKm: 55 },
  { id: 'walk', labelKey: 'runModeWalking', strideMeters: 0.72, kcalPerKm: 45 },
];

interface SavedRunRecord {
  id: string;
  mode: ActivityMode;
  seconds: number;
  distanceMeters: number;
  steps: number;
  calories: number;
  date: number;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatElapsed(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

function formatPace(seconds: number, distanceKm: number): string {
  if (distanceKm < 0.05 || seconds < 5) return '--:--';
  const paceSecPerKm = seconds / distanceKm;
  if (!Number.isFinite(paceSecPerKm) || paceSecPerKm > 3600) return '--:--';
  const m = Math.floor(paceSecPerKm / 60);
  const s = Math.round(paceSecPerKm % 60);
  return `${m}:${String(s === 60 ? 59 : s).padStart(2, '0')}`;
}

interface Props {
  user: User;
}

export default function RunningTracker({ user }: Props) {
  const { t, languageInfo } = useApp();
  const storageKey = `vf_runs_v1_${user.uid}`;

  const [mode, setMode] = useState<ActivityMode>('run');
  const [status, setStatus] = useState<'idle' | 'running' | 'paused'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [gpsMeters, setGpsMeters] = useState(0);
  const [sensorSteps, setSensorSteps] = useState(0);
  const [gpsState, setGpsState] = useState<'off' | 'active' | 'denied' | 'unsupported'>('off');
  const [motionState, setMotionState] = useState<'off' | 'active' | 'denied' | 'unsupported'>('off');
  const [savedNotice, setSavedNotice] = useState(false);
  const [saving, setSaving] = useState(false);

  const [recentRuns, setRecentRuns] = useState<SavedRunRecord[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as SavedRunRecord[];
      }
    } catch {
      // ignore
    }
    return [];
  });

  const watchIdRef = useRef<number | null>(null);
  const lastPosRef = useRef<{ lat: number; lon: number; ts: number } | null>(null);
  const lastStepTsRef = useRef(0);
  const prevMagRef = useRef(9.8);
  const motionHandlerRef = useRef<((e: DeviceMotionEvent) => void) | null>(null);

  const modeCfg = MODES.find((m) => m.id === mode) || MODES[0];

  const stopSensors = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    lastPosRef.current = null;

    if (motionHandlerRef.current && typeof window !== 'undefined') {
      window.removeEventListener('devicemotion', motionHandlerRef.current);
      motionHandlerRef.current = null;
    }
  }, []);

  const startSensors = useCallback(async () => {
    // 1. GPS distance tracking
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      setGpsState('active');
      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;
          if (accuracy && accuracy > 40) return;
          const nowTs = pos.timestamp || Date.now();
          const prev = lastPosRef.current;
          if (prev) {
            const dtSec = Math.max(0.5, (nowTs - prev.ts) / 1000);
            const dist = haversineMeters(prev.lat, prev.lon, latitude, longitude);
            const speedMps = dist / dtSec;
            // Filter GPS noise (< 3m) and impossible jumps (> 12 m/s)
            if (dist >= 3 && speedMps <= 12) {
              setGpsMeters((m) => m + dist);
              lastPosRef.current = { lat: latitude, lon: longitude, ts: nowTs };
            }
          } else {
            lastPosRef.current = { lat: latitude, lon: longitude, ts: nowTs };
          }
        },
        () => {
          setGpsState('denied');
        },
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 }
      );
    } else {
      setGpsState('unsupported');
    }

    // 2. Accelerometer step detection (with iOS 13+ permission support)
    if (typeof window !== 'undefined' && 'DeviceMotionEvent' in window) {
      try {
        const DME = DeviceMotionEvent as unknown as {
          requestPermission?: () => Promise<'granted' | 'denied'>;
        };
        if (typeof DME.requestPermission === 'function') {
          const permission = await DME.requestPermission();
          if (permission !== 'granted') {
            setMotionState('denied');
            return;
          }
        }
        const handler = (event: DeviceMotionEvent) => {
          const acc = event.accelerationIncludingGravity;
          if (!acc) return;
          const x = acc.x ?? 0;
          const y = acc.y ?? 0;
          const z = acc.z ?? 0;
          const mag = Math.sqrt(x * x + y * y + z * z);
          const now = Date.now();
          // Peak step threshold above resting gravity (~9.8 m/s²)
          if (prevMagRef.current < 11.4 && mag >= 11.4 && now - lastStepTsRef.current >= 280) {
            lastStepTsRef.current = now;
            setSensorSteps((s) => s + 1);
          }
          prevMagRef.current = mag;
        };
        motionHandlerRef.current = handler;
        window.addEventListener('devicemotion', handler);
        setMotionState('active');
      } catch {
        setMotionState('denied');
      }
    } else {
      setMotionState('unsupported');
    }
  }, []);

  useEffect(() => {
    if (status !== 'running') return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [status]);

  useEffect(() => {
    return () => {
      stopSensors();
    };
  }, [stopSensors]);

  // Smart reconciliation: prefer real GPS for distance, real accelerometer for steps, cross-estimate if one is unavailable
  const estimatedDistanceFromSteps = sensorSteps * modeCfg.strideMeters;
  const distanceMeters = gpsMeters >= 5 ? gpsMeters : estimatedDistanceFromSteps;
  const distanceKm = distanceMeters / 1000;
  const steps =
    sensorSteps > 0
      ? sensorSteps
      : Math.round(distanceMeters / modeCfg.strideMeters);
  const calories = Math.round(distanceKm * modeCfg.kcalPerKm);

  const handleStart = async () => {
    setSavedNotice(false);
    playBeep('go');
    setStatus('running');
    await startSensors();
  };

  const handlePause = () => {
    playBeep('rest');
    setStatus('paused');
    stopSensors();
  };

  const handleReset = () => {
    stopSensors();
    setStatus('idle');
    setElapsedSec(0);
    setGpsMeters(0);
    setSensorSteps(0);
    setGpsState('off');
    setMotionState('off');
    setSavedNotice(false);
  };

  const handleFinishAndSave = async () => {
    if (elapsedSec < 5) return;
    setSaving(true);
    stopSensors();
    setStatus('idle');
    playBeep('finish');

    const record: SavedRunRecord = {
      id: `run_${Date.now()}`,
      mode,
      seconds: elapsedSec,
      distanceMeters: Math.round(distanceMeters),
      steps,
      calories: Math.max(5, calories),
      date: Date.now(),
    };

    try {
      const updated = [record, ...recentRuns].slice(0, 15);
      setRecentRuns(updated);
      try {
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }

      await addDoc(collection(db, 'workout_history'), {
        userId: user.uid,
        workoutId: `tracker_${mode}`,
        title: `${t(modeCfg.labelKey)} · ${distanceKm.toFixed(2)} ${t('unitKm')}`.slice(0, 120),
        calories: Math.max(5, calories),
        duration: Math.max(1, Math.round(elapsedSec / 60)),
        date: record.date,
      });

      setSavedNotice(true);
      setElapsedSec(0);
      setGpsMeters(0);
      setSensorSteps(0);
      setGpsState('off');
      setMotionState('off');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'workout_history');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card-sleek !p-6 md:!p-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-ink">{t('runTrackerTitle')}</h3>
          <p className="text-sm text-ink-secondary mt-1">{t('runTrackerSub')}</p>
        </div>

        {/* Mode selector */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-gray-100 dark:bg-white/5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={status !== 'idle'}
              onClick={() => setMode(m.id)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                mode === m.id
                  ? 'bg-surface text-primary shadow-sm'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t(m.labelKey)}
            </button>
          ))}
        </div>
      </div>

      {/* Live Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <Timer size={14} className="text-primary" />
            <span>{t('runTimeLabel')}</span>
          </div>
          <p className="text-2xl md:text-3xl font-bold text-ink tabular-nums">
            {formatElapsed(elapsedSec)}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <MapPin size={14} className="text-secondary" />
            <span>{t('runDistanceLabel')}</span>
          </div>
          <p className="text-2xl md:text-3xl font-bold text-ink tabular-nums">
            {distanceKm.toFixed(2)} <span className="text-sm font-medium text-ink-muted">{t('unitKm')}</span>
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <Footprints size={14} className="text-emerald-600 dark:text-emerald-400" />
            <span>{t('runStepsLabel')}</span>
          </div>
          <p className="text-2xl md:text-3xl font-bold text-ink tabular-nums">
            {steps.toLocaleString(languageInfo.locale)}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
            <Gauge size={14} className="text-primary" />
            <span>{t('runPaceLabel')}</span>
          </div>
          <p className="text-2xl md:text-3xl font-bold text-ink tabular-nums">
            {formatPace(elapsedSec, distanceKm)} <span className="text-xs font-medium text-ink-muted">/{t('unitKm')}</span>
          </p>
        </div>
      </div>

      {/* Inline secondary metrics + sensor state */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <Flame size={14} className="text-primary" />
          {calories} {t('unitKcal')}
        </span>
        <span>
          GPS: {gpsState === 'active' ? t('runSensorOn') : gpsState === 'denied' ? t('runSensorOff') : t('runSensorReady')}
          {' · '}
          {t('runMotionSensor')}: {motionState === 'active' ? t('runSensorOn') : motionState === 'denied' ? t('runSensorOff') : t('runSensorReady')}
        </span>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3">
        {status === 'running' ? (
          <button
            type="button"
            onClick={handlePause}
            className="flex-1 min-w-[160px] min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-amber-500 text-white font-semibold text-sm shadow-lg shadow-amber-500/20 cursor-pointer whitespace-nowrap"
          >
            <Pause size={18} />
            <span>{t('pauseTimer')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStart}
            className="flex-1 min-w-[160px] min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-primary text-white font-semibold text-sm shadow-lg shadow-primary/20 cursor-pointer whitespace-nowrap"
          >
            <Play size={18} />
            <span>{status === 'paused' ? t('resumeTimer') : t('runStartBtn')}</span>
          </button>
        )}

        {(status !== 'idle' || elapsedSec > 0) && (
          <>
            <button
              type="button"
              disabled={saving || elapsedSec < 5}
              onClick={handleFinishAndSave}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 text-white font-semibold text-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Square size={16} />
              <span>{t('runFinishSaveBtn')}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label={t('resetTimer')}
              className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-2xl bg-gray-100 dark:bg-white/10 text-ink hover:text-primary cursor-pointer"
            >
              <RotateCcw size={18} />
            </button>
          </>
        )}
      </div>

      {savedNotice && (
        <p role="status" className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
          <Check size={16} />
          {t('runSavedNotice')}
        </p>
      )}

      <p className="text-xs text-ink-muted leading-relaxed">{t('runPhoneHint')}</p>

      {/* Recent Runs History */}
      {recentRuns.length > 0 && (
        <div className="pt-4 border-t border-black/5 dark:border-white/10 space-y-2">
          <h4 className="text-sm font-semibold text-ink">{t('runHistoryTitle')}</h4>
          <div className="divide-y divide-black/5 dark:divide-white/10">
            {recentRuns.slice(0, 5).map((r) => {
              const mCfg = MODES.find((x) => x.id === r.mode) || MODES[0];
              return (
                <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <p className="font-semibold text-ink">{t(mCfg.labelKey)}</p>
                    <p className="text-xs text-ink-muted">
                      {new Date(r.date).toLocaleDateString(languageInfo.locale, {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-medium text-ink-secondary tabular-nums">
                    <span>{formatElapsed(r.seconds)}</span>
                    <span>·</span>
                    <span>{(r.distanceMeters / 1000).toFixed(2)} {t('unitKm')}</span>
                    <span>·</span>
                    <span>{r.steps.toLocaleString(languageInfo.locale)} {t('runStepsShort')}</span>
                    <span>·</span>
                    <span className="text-primary font-semibold">{r.calories} {t('unitKcal')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
