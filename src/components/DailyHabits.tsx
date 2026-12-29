import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { Check, Plus, Trash2, Flame } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

interface HabitItem {
  id: string;
  label?: string;
  defaultKey?: string;
}

interface StoredHabitsState {
  habits: HabitItem[];
  completions: Record<string, string[]>;
}

const DEFAULT_HABITS: HabitItem[] = [
  { id: 'stretch', defaultKey: 'habitStretch' },
  { id: 'walk', defaultKey: 'habitWalk' },
  { id: 'screenfree', defaultKey: 'habitScreenFree' },
  { id: 'vitamins', defaultKey: 'habitVitamins' },
  { id: 'gratitude', defaultKey: 'habitGratitude' },
];

function getDateKey(date: Date): string {
  return date.toISOString().split('T')[0];
}

function computeHabitStreak(completions: Record<string, string[]>): number {
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 60; i++) {
    const key = getDateKey(cursor);
    const done = completions[key] || [];
    if (done.length > 0) {
      streak++;
    } else if (i > 0) {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

interface Props {
  userId: string;
}

export default function DailyHabits({ userId }: Props) {
  const { t } = useApp();
  const storageKey = `vf_habits_v1_${userId}`;
  const todayStr = getDateKey(new Date());

  const [state, setState] = useState<StoredHabitsState>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredHabitsState;
        if (Array.isArray(parsed.habits) && parsed.completions && typeof parsed.completions === 'object') {
          return parsed;
        }
      }
    } catch {
      // fall through to defaults
    }
    return { habits: DEFAULT_HABITS, completions: {} };
  });

  const [newHabitText, setNewHabitText] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, state]);

  const todayDone = state.completions[todayStr] || [];
  const completedCount = state.habits.filter((h) => todayDone.includes(h.id)).length;
  const totalCount = state.habits.length;
  const progressPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const streak = useMemo(() => computeHabitStreak(state.completions), [state.completions]);

  const toggleHabit = (id: string) => {
    setState((prev) => {
      const current = prev.completions[todayStr] || [];
      const next = current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id];
      return {
        ...prev,
        completions: {
          ...prev.completions,
          [todayStr]: next,
        },
      };
    });
  };

  const addHabit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newHabitText.trim().slice(0, 80);
    if (!trimmed) return;
    const newItem: HabitItem = {
      id: `custom_${Date.now()}`,
      label: trimmed,
    };
    setState((prev) => ({
      ...prev,
      habits: [...prev.habits, newItem],
    }));
    setNewHabitText('');
  };

  const deleteHabit = (id: string) => {
    setState((prev) => {
      const updatedCompletions: Record<string, string[]> = {};
      for (const day of Object.keys(prev.completions)) {
        const ids = prev.completions[day] || [];
        updatedCompletions[day] = ids.filter((x) => x !== id);
      }
      return {
        habits: prev.habits.filter((h) => h.id !== id),
        completions: updatedCompletions,
      };
    });
  };

  return (
    <div className="card-sleek !p-6 md:!p-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-ink">{t('habitsTitle')}</h3>
          <p className="text-sm text-ink-secondary mt-1">{t('habitsSub')}</p>
        </div>
        <div className="flex items-center gap-4 text-xs text-ink-muted tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
            <Flame size={15} />
            {t('habitsStreakLabel', { count: streak })}
          </span>
          <span aria-hidden="true">·</span>
          <span>{t('habitsProgressSummary', { done: completedCount, total: totalCount })}</span>
        </div>
      </div>

      {/* Slim completion bar */}
      <div className="space-y-2">
        <div className="h-2.5 w-full rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <p className="text-xs text-ink-muted tabular-nums">{progressPct}%</p>
      </div>

      {/* Habit rows */}
      <div className="divide-y divide-black/5 dark:divide-white/10">
        {state.habits.length > 0 ? (
          state.habits.map((habit) => {
            const isDone = todayDone.includes(habit.id);
            const title = habit.defaultKey ? t(habit.defaultKey) : habit.label || '';
            return (
              <div
                key={habit.id}
                className="flex items-center justify-between gap-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => toggleHabit(habit.id)}
                  className="flex-1 min-h-[48px] flex items-center gap-3.5 text-start cursor-pointer group"
                >
                  <span
                    className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      isDone
                        ? 'bg-primary border-primary text-white'
                        : 'border-gray-300 dark:border-white/25 group-hover:border-primary'
                    }`}
                  >
                    {isDone && <Check size={14} strokeWidth={3} />}
                  </span>
                  <span className={`text-sm font-medium transition-colors ${isDone ? 'line-through text-ink-muted' : 'text-ink'}`}>
                    {title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteHabit(habit.id)}
                  aria-label={t('delete')}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-ink-muted hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })
        ) : (
          <p className="py-6 text-sm text-ink-muted text-center">{t('habitsEmpty')}</p>
        )}
      </div>

      {/* Add new habit */}
      <form onSubmit={addHabit} className="flex flex-col sm:flex-row gap-3 pt-2">
        <input
          type="text"
          value={newHabitText}
          onChange={(e) => setNewHabitText(e.target.value)}
          placeholder={t('habitsPlaceholder')}
          maxLength={80}
          className="flex-1 min-h-[46px] px-4 rounded-2xl bg-gray-50 dark:bg-white/5 text-sm font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          type="submit"
          className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl bg-primary text-white font-semibold text-sm shadow-lg shadow-primary/20 hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
        >
          <Plus size={16} />
          <span>{t('habitsAddBtn')}</span>
        </button>
      </form>
    </div>
  );
}
