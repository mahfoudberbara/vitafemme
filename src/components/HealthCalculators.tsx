import { useState, useMemo } from 'react';
import { Calculator, Droplets, Flame } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

type ActivityLevel = 'light' | 'moderate' | 'active';
type GoalMode = 'maintain' | 'tone' | 'energy';

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
};

const ACTIVITY_WATER_BONUS_ML: Record<ActivityLevel, number> = {
  light: 0,
  moderate: 350,
  active: 650,
};

const GOAL_DELTA: Record<GoalMode, number> = {
  maintain: 0,
  tone: -250,
  energy: 250,
};

export default function HealthCalculators() {
  const { t } = useApp();

  const [heightCm, setHeightCm] = useState(165);
  const [weightKg, setWeightKg] = useState(62);
  const [age, setAge] = useState(29);
  const [activity, setActivity] = useState<ActivityLevel>('moderate');
  const [goal, setGoal] = useState<GoalMode>('maintain');

  const results = useMemo(() => {
    const h = Math.min(230, Math.max(120, Number(heightCm) || 165));
    const w = Math.min(220, Math.max(30, Number(weightKg) || 62));
    const a = Math.min(100, Math.max(14, Number(age) || 29));

    const heightM = h / 100;
    const bmi = w / (heightM * heightM);

    let bmiCategoryKey = 'calcBmiHealthy';
    if (bmi < 18.5) bmiCategoryKey = 'calcBmiUnder';
    else if (bmi >= 25 && bmi < 30) bmiCategoryKey = 'calcBmiOver';
    else if (bmi >= 30) bmiCategoryKey = 'calcBmiObese';

    const waterLiters = (w * 33 + ACTIVITY_WATER_BONUS_ML[activity]) / 1000;

    // Mifflin-St Jeor formula (female baseline)
    const bmr = 10 * w + 6.25 * h - 5 * a - 161;
    const tdee = Math.max(1200, Math.round(bmr * ACTIVITY_FACTOR[activity] + GOAL_DELTA[goal]));

    const proteinG = Math.round((tdee * 0.25) / 4);
    const carbsG = Math.round((tdee * 0.45) / 4);
    const fatG = Math.round((tdee * 0.30) / 9);

    return {
      bmi: bmi.toFixed(1),
      bmiCategoryKey,
      waterLiters: waterLiters.toFixed(2),
      tdee,
      proteinG,
      carbsG,
      fatG,
    };
  }, [heightCm, weightKg, age, activity, goal]);

  return (
    <div className="space-y-6">
      <div className="card-sleek !p-6 md:!p-8 space-y-6">
        <div>
          <h3 className="text-xl font-bold text-ink">{t('calcTitle')}</h3>
          <p className="text-sm text-ink-secondary mt-1">{t('calcSub')}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="space-y-2 block">
            <span className="text-xs font-medium text-ink-muted">{t('calcHeightLabel')}</span>
            <input
              type="number"
              min={120}
              max={230}
              value={heightCm}
              onChange={(e) => setHeightCm(Number(e.target.value))}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </label>
          <label className="space-y-2 block">
            <span className="text-xs font-medium text-ink-muted">{t('calcWeightLabel')}</span>
            <input
              type="number"
              min={30}
              max={220}
              value={weightKg}
              onChange={(e) => setWeightKg(Number(e.target.value))}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </label>
          <label className="space-y-2 block">
            <span className="text-xs font-medium text-ink-muted">{t('calcAgeLabel')}</span>
            <input
              type="number"
              min={14}
              max={100}
              value={age}
              onChange={(e) => setAge(Number(e.target.value))}
              className="w-full min-h-[46px] px-4 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <span className="text-xs font-medium text-ink-muted">{t('calcActivityLabel')}</span>
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-gray-100 dark:bg-white/5">
              {(['light', 'moderate', 'active'] as ActivityLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setActivity(level)}
                  className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                    activity === level
                      ? 'bg-surface text-primary shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {t(level === 'light' ? 'calcActivityLight' : level === 'moderate' ? 'calcActivityModerate' : 'calcActivityActive')}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-ink-muted">{t('calcGoalLabel')}</span>
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-gray-100 dark:bg-white/5">
              {(['tone', 'maintain', 'energy'] as GoalMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setGoal(mode)}
                  className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                    goal === mode
                      ? 'bg-surface text-primary shadow-sm'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {t(mode === 'tone' ? 'calcGoalTone' : mode === 'maintain' ? 'calcGoalMaintain' : 'calcGoalEnergy')}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Results row — clean single-level cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card-sleek !p-6 space-y-2">
          <div className="flex items-center gap-2 text-primary text-xs font-semibold">
            <Calculator size={16} />
            <span>{t('calcBmiTitle')}</span>
          </div>
          <p className="text-3xl font-bold text-ink tabular-nums">{results.bmi}</p>
          <p className="text-sm text-ink-secondary font-medium">{t(results.bmiCategoryKey)}</p>
        </div>

        <div className="card-sleek !p-6 space-y-2">
          <div className="flex items-center gap-2 text-secondary text-xs font-semibold">
            <Droplets size={16} />
            <span>{t('calcWaterTitle')}</span>
          </div>
          <p className="text-3xl font-bold text-ink tabular-nums">{results.waterLiters} L</p>
          <p className="text-sm text-ink-secondary font-medium">{t('calcWaterNote')}</p>
        </div>

        <div className="card-sleek !p-6 space-y-2">
          <div className="flex items-center gap-2 text-primary text-xs font-semibold">
            <Flame size={16} />
            <span>{t('calcCaloriesTitle')}</span>
          </div>
          <p className="text-3xl font-bold text-ink tabular-nums">{results.tdee} {t('unitKcal')}</p>
          <p className="text-xs text-ink-muted tabular-nums">
            {t('protein')} {results.proteinG}g · {t('carbs')} {results.carbsG}g · {t('fat')} {results.fatG}g
          </p>
        </div>
      </div>

      <p className="text-xs text-ink-muted">{t('calcDisclaimer')}</p>
    </div>
  );
}
