import { CycleSettings } from '../types';

export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';

export interface CycleStatus {
  day: number;
  cycleLength: number;
  phase: CyclePhase;
  daysUntilNext: number;
  progressPercent: number;
}

export function computeCycleStatus(settings: CycleSettings): CycleStatus {
  const startMs = new Date(`${settings.lastPeriodStart}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.floor((today.getTime() - startMs) / (1000 * 60 * 60 * 24));
  const length = Math.min(45, Math.max(21, settings.cycleLength || 28));
  const periodLen = Math.min(10, Math.max(2, settings.periodLength || 5));

  const day = (((diffDays % length) + length) % length) + 1;
  const daysUntilNext = day === 1 && diffDays >= 0 ? 0 : length - day + 1;

  let phase: CyclePhase;
  if (day <= periodLen) {
    phase = 'menstrual';
  } else if (day <= Math.max(periodLen + 1, length - 16)) {
    phase = 'follicular';
  } else if (day <= Math.max(periodLen + 4, length - 12)) {
    phase = 'ovulation';
  } else {
    phase = 'luteal';
  }

  return {
    day,
    cycleLength: length,
    phase,
    daysUntilNext,
    progressPercent: Math.round((day / length) * 100),
  };
}

export function computeStreak(dates: number[]): number {
  if (dates.length === 0) return 0;
  const daySet = new Set(
    dates.map((ms) => {
      const d = new Date(ms);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    })
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let cursor = today.getTime();
  if (!daySet.has(cursor)) {
    cursor -= 86400000;
    if (!daySet.has(cursor)) return 0;
  }
  let streak = 0;
  while (daySet.has(cursor)) {
    streak += 1;
    cursor -= 86400000;
  }
  return streak;
}
