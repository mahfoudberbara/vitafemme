import { useState, useEffect, useRef, ChangeEvent } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  query,
  where,
  onSnapshot,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  limit,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { MealPlan, ShoppingItem, WaterLog, MealAnalysis } from '../types';
import { useApp } from '../contexts/AppContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  Coffee,
  Sun,
  Moon,
  Apple,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Sparkles,
  Loader2,
  Droplets,
  Plus,
  Minus,
  ShoppingBag,
  Trash2,
  Check,
  Camera,
} from 'lucide-react';
import {
  generateNutritionAdvice,
  generateShoppingListAI,
  analyzeMealPhotoAI,
} from '../services/ai';

interface Props {
  user: User;
}

type MealKey = 'breakfast' | 'lunch' | 'dinner' | 'snacks';

export default function Nutrition({ user }: Props) {
  const { t, languageInfo } = useApp();
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [mealPlan, setMealPlan] = useState<MealPlan | null>(null);
  const [editing, setEditing] = useState<MealKey | null>(null);
  const [tempValue, setTempValue] = useState('');

  // Hydration
  const [waterMl, setWaterMl] = useState(0);
  const [goalMl, setGoalMl] = useState(2000);

  // Shopping list
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>([]);
  const [newItemName, setNewItemName] = useState('');
  const [isGenShopping, setIsGenShopping] = useState(false);

  // AI Nutrition Advice
  const [advice, setAdvice] = useState<string | null>(null);
  const [adviceError, setAdviceError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // Meal Photo Scanner
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<MealAnalysis | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanTargetMeal, setScanTargetMeal] = useState<MealKey>('lunch');
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setAdvice(null);
    setAdviceError(null);

    const q = query(
      collection(db, 'meals'),
      where('userId', '==', user.uid),
      where('date', '==', selectedDate),
      limit(1)
    );
    const unsubMeals = onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          setMealPlan({ id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as MealPlan);
        } else {
          setMealPlan(null);
        }
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'meals')
    );

    const waterDocId = `${user.uid}_${selectedDate}`;
    const unsubWater = onSnapshot(
      doc(db, 'water_logs', waterDocId),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as WaterLog;
          setWaterMl(d.amountMl || 0);
          setGoalMl(d.goalMl || 2000);
        } else {
          setWaterMl(0);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `water_logs/${waterDocId}`)
    );

    return () => {
      unsubMeals();
      unsubWater();
    };
  }, [user.uid, selectedDate]);

  useEffect(() => {
    const sq = query(
      collection(db, 'shopping_items'),
      where('userId', '==', user.uid),
      limit(80)
    );
    const unsub = onSnapshot(
      sq,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as ShoppingItem))
          .sort((a, b) => a.createdAt - b.createdAt);
        setShoppingItems(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'shopping_items')
    );
    return unsub;
  }, [user.uid]);

  const updateWater = async (delta: number, nextGoal?: number) => {
    const waterDocId = `${user.uid}_${selectedDate}`;
    const newAmount = Math.max(0, Math.min(10000, waterMl + delta));
    const newGoal = nextGoal ?? goalMl;
    setWaterMl(newAmount);
    setGoalMl(newGoal);
    try {
      await setDoc(doc(db, 'water_logs', waterDocId), {
        userId: user.uid,
        date: selectedDate,
        amountMl: newAmount,
        goalMl: newGoal,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `water_logs/${waterDocId}`);
    }
  };

  const saveMeal = async (mealKey: MealKey, valueOverride?: string) => {
    const docId = mealPlan?.id || `${user.uid}_${selectedDate}`;
    const val = (valueOverride ?? tempValue).trim().slice(0, 500);
    const updatedPlan = {
      userId: user.uid,
      date: selectedDate,
      breakfast: mealPlan?.breakfast || '',
      lunch: mealPlan?.lunch || '',
      dinner: mealPlan?.dinner || '',
      snacks: mealPlan?.snacks || '',
      [mealKey]: val,
    };
    try {
      await setDoc(doc(db, 'meals', docId), updatedPlan, { merge: true });
      setEditing(null);
      if (valueOverride !== undefined) {
        setSavedToast(true);
        setTimeout(() => setSavedToast(false), 2200);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `meals/${docId}`);
    }
  };

  const fetchAdvice = async () => {
    if (!mealPlan) return;
    setIsGenerating(true);
    setAdviceError(null);
    try {
      const result = await generateNutritionAdvice(mealPlan, languageInfo.name);
      setAdvice(result);
    } catch (err) {
      setAdviceError(err instanceof Error ? err.message : t('errNutritionAdvice'));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddShoppingItem = async () => {
    const trimmed = newItemName.trim().slice(0, 120);
    if (!trimmed) return;
    setNewItemName('');
    try {
      await addDoc(collection(db, 'shopping_items'), {
        userId: user.uid,
        name: trimmed,
        category: 'General',
        checked: false,
        createdAt: Date.now(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'shopping_items');
    }
  };

  const handleGenerateShopping = async () => {
    const combined = [mealPlan?.breakfast, mealPlan?.lunch, mealPlan?.dinner, mealPlan?.snacks]
      .filter(Boolean)
      .join(', ');
    if (!combined) return;
    setIsGenShopping(true);
    try {
      const items = await generateShoppingListAI(combined, languageInfo.name);
      const now = Date.now();
      await Promise.all(
        items.slice(0, 15).map((item, idx) =>
          addDoc(collection(db, 'shopping_items'), {
            userId: user.uid,
            name: item.name.slice(0, 120),
            category: (item.category || 'General').slice(0, 60),
            checked: false,
            createdAt: now + idx,
          })
        )
      );
    } catch (err) {
      setAdviceError(err instanceof Error ? err.message : t('errShoppingList'));
    } finally {
      setIsGenShopping(false);
    }
  };

  const toggleShoppingItem = async (item: ShoppingItem) => {
    if (!item.id) return;
    try {
      await updateDoc(doc(db, 'shopping_items', item.id), { checked: !item.checked });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `shopping_items/${item.id}`);
    }
  };

  const removeShoppingItem = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'shopping_items', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `shopping_items/${id}`);
    }
  };

  const clearCheckedItems = async () => {
    const checked = shoppingItems.filter((i) => i.checked && i.id);
    await Promise.all(checked.map((i) => removeShoppingItem(i.id!)));
  };

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setScanError(t('errImageType'));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setScanError(t('errImageSize'));
      return;
    }
    setScanError(null);
    setScanResult(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setPhotoPreview(dataUrl);
      setIsScanning(true);
      try {
        const result = await analyzeMealPhotoAI(dataUrl, file.type, languageInfo.name);
        setScanResult(result);
      } catch (err) {
        setScanError(err instanceof Error ? err.message : t('errPhotoScan'));
      } finally {
        setIsScanning(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const meals: { key: MealKey; label: string; icon: typeof Coffee; color: string }[] = [
    { key: 'breakfast', label: t('breakfast'), icon: Coffee, color: 'bg-amber-100/70 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400' },
    { key: 'lunch', label: t('lunch'), icon: Sun, color: 'bg-orange-100/70 dark:bg-orange-500/20 text-orange-600 dark:text-orange-400' },
    { key: 'dinner', label: t('dinner'), icon: Moon, color: 'bg-indigo-100/70 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400' },
    { key: 'snacks', label: t('snacks'), icon: Apple, color: 'bg-green-100/70 dark:bg-green-500/20 text-green-600 dark:text-green-400' },
  ];

  const changeDate = (days: number) => {
    const d = new Date(`${selectedDate}T00:00:00`);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  const waterPct = Math.min(100, Math.round((waterMl / Math.max(500, goalMl)) * 100));

  return (
    <div className="space-y-8 pb-16">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-ink">{t('nutritionTitle')}</h2>
          <p className="text-ink-secondary mt-2 font-medium">{t('nutritionSub')}</p>
        </div>

        <div className="flex items-center gap-3 bg-surface p-2 rounded-2xl shadow-sleek self-start border border-black/5 dark:border-white/10">
          <button onClick={() => changeDate(-1)} className="p-2.5 hover:bg-gray-50 dark:hover:bg-white/5 rounded-xl transition-all cursor-pointer text-ink">
            <ChevronLeft size={18} />
          </button>
          <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-widest px-3 border-x border-gray-100 dark:border-white/10 text-ink">
            <Calendar size={15} className="text-primary" />
            {new Date(`${selectedDate}T00:00:00`).toLocaleDateString(languageInfo.locale, { day: 'numeric', month: 'long' })}
          </div>
          <button onClick={() => changeDate(1)} className="p-2.5 hover:bg-gray-50 dark:hover:bg-white/5 rounded-xl transition-all cursor-pointer text-ink">
            <ChevronRight size={18} />
          </button>
        </div>
      </header>

      {/* Meal Plan Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {meals.map((meal) => (
          <motion.div key={meal.key} layout className="card-sleek flex flex-col min-h-[155px] group">
            <div className="sleek-title mb-4">
              <span className="sleek-dot"></span> {meal.label}
            </div>

            {editing === meal.key ? (
              <div className="space-y-3 flex-1">
                <textarea
                  autoFocus
                  maxLength={500}
                  className="w-full p-4 bg-gray-50 dark:bg-white/5 border-none rounded-2xl focus:ring-2 focus:ring-primary font-semibold text-sm min-h-[100px] text-ink"
                  value={tempValue}
                  onChange={(e) => setTempValue(e.target.value)}
                  placeholder={t('mealPlaceholder')}
                />
                <div className="flex gap-2">
                  <button onClick={() => saveMeal(meal.key)} className="flex-1 py-3 bg-primary text-white rounded-xl font-black uppercase tracking-widest text-[11px] cursor-pointer">
                    {t('save')}
                  </button>
                  <button onClick={() => setEditing(null)} className="px-5 py-3 text-ink-muted font-black uppercase tracking-widest text-[11px] cursor-pointer">
                    {t('close')}
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={() => {
                  setEditing(meal.key);
                  setTempValue(mealPlan?.[meal.key] || '');
                }}
                className="flex-1 cursor-pointer flex flex-col"
              >
                <div className="flex items-center gap-4 mb-3">
                  <div className={`p-3.5 rounded-2xl ${meal.color}`}>
                    <meal.icon size={22} />
                  </div>
                  <p className={`text-sm leading-relaxed font-medium flex-1 ${mealPlan?.[meal.key] ? 'text-ink' : 'text-ink-muted italic'}`}>
                    {mealPlan?.[meal.key] || t('nothingPlanned')}
                  </p>
                </div>
                <div className="mt-auto text-[10px] font-black uppercase tracking-widest text-primary opacity-70 group-hover:opacity-100 flex items-center gap-1">
                  {t('editMeal')} <ChevronRight size={12} />
                </div>
              </div>
            )}
          </motion.div>
        ))}
      </div>

      {/* Interactive Hydration Tracker + AI Meal Photo Scanner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-sleek space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="sleek-title">
              <span className="sleek-dot !bg-secondary"></span> {t('waterGoal')}
            </div>
            <select
              value={goalMl}
              onChange={(e) => updateWater(0, Number(e.target.value))}
              className="text-xs font-bold bg-gray-50 dark:bg-white/5 text-ink rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-secondary"
              aria-label={t('goalLabel')}
            >
              {[1500, 2000, 2500, 3000, 3500].map((g) => (
                <option key={g} value={g}>{(g / 1000).toFixed(1)} L</option>
              ))}
            </select>
          </div>

          <div className="flex items-end justify-between">
            <div className="flex items-baseline gap-2">
              <Droplets className="text-secondary" size={28} />
              <span className="text-4xl font-black tracking-tighter text-ink">{(waterMl / 1000).toFixed(2)} L</span>
            </div>
            <span className="text-xs font-black text-secondary">{waterPct}%</span>
          </div>

          <div className="h-4 bg-gray-100 dark:bg-white/10 rounded-full overflow-hidden">
            <motion.div
              animate={{ width: `${waterPct}%` }}
              transition={{ duration: 0.35 }}
              className="h-full bg-secondary rounded-full"
            />
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => updateWater(-250)}
              className="flex-1 py-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 text-ink font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <Minus size={16} /> {t('removeWater')}
            </button>
            <button
              onClick={() => updateWater(250)}
              className="flex-1 py-3.5 rounded-2xl bg-secondary text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-secondary/20 hover:opacity-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus size={16} /> {t('addWater')}
            </button>
          </div>
        </div>

        {/* AI Meal Photo Scanner */}
        <div className="card-sleek space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="sleek-title">
              <span className="sleek-dot"></span> {t('scanMealTitle')}
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isScanning}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-[11px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
            >
              <Camera size={14} /> {t('scanMealBtn')}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              className="hidden"
            />
          </div>

          {!photoPreview && !scanResult && (
            <p className="text-sm text-ink-secondary font-medium py-4">{t('scanMealSub')}</p>
          )}

          {isScanning && (
            <div className="flex items-center gap-3 py-6 text-primary font-bold text-sm">
              <Loader2 className="animate-spin" size={18} /> {t('analyzingPhoto')}
            </div>
          )}

          {scanError && <p className="text-xs font-bold text-red-500">{scanError}</p>}

          {scanResult && (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                {photoPreview && (
                  <img src={photoPreview} alt={scanResult.dishName} className="w-16 h-16 rounded-2xl object-cover" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-black text-ink truncate">{scanResult.dishName}</p>
                  <p className="text-xs font-bold text-primary">{scanResult.calories} {t('unitKcal')}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-primary-soft">
                  <p className="text-[10px] font-bold uppercase text-ink-muted">{t('protein')}</p>
                  <p className="text-sm font-black text-ink">{scanResult.protein}g</p>
                </div>
                <div className="p-2.5 rounded-xl bg-secondary-soft">
                  <p className="text-[10px] font-bold uppercase text-ink-muted">{t('carbs')}</p>
                  <p className="text-sm font-black text-ink">{scanResult.carbs}g</p>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15">
                  <p className="text-[10px] font-bold uppercase text-ink-muted">{t('fat')}</p>
                  <p className="text-sm font-black text-ink">{scanResult.fat}g</p>
                </div>
              </div>
              {scanResult.tip && <p className="text-xs text-ink-secondary italic">"{scanResult.tip}"</p>}
              <div className="flex gap-2">
                <select
                  value={scanTargetMeal}
                  onChange={(e) => setScanTargetMeal(e.target.value as MealKey)}
                  className="rounded-xl bg-gray-50 dark:bg-white/5 px-3 py-2 text-xs font-bold text-ink"
                >
                  <option value="breakfast">{t('breakfast')}</option>
                  <option value="lunch">{t('lunch')}</option>
                  <option value="dinner">{t('dinner')}</option>
                  <option value="snacks">{t('snacks')}</option>
                </select>
                <button
                  onClick={() =>
                    saveMeal(
                      scanTargetMeal,
                      `${scanResult.dishName} (~${scanResult.calories} ${t('unitKcal')} | ${t('protein')}: ${scanResult.protein}g, ${t('carbs')}: ${scanResult.carbs}g, ${t('fat')}: ${scanResult.fat}g)`
                    )
                  }
                  className="flex-1 py-2.5 px-4 rounded-xl bg-primary text-white text-xs font-black uppercase tracking-wider cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {savedToast ? <><Check size={14} /> {t('mealSaved')}</> : t('addToMealPlan')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Shopping List + AI Generator */}
      <div className="card-sleek space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="sleek-title">
            <span className="sleek-dot"></span> <ShoppingBag size={14} /> {t('shoppingList')}
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={!mealPlan || isGenShopping}
              onClick={handleGenerateShopping}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-[11px] font-black uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {isGenShopping ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {t('generateShoppingAI')}
            </button>
            {shoppingItems.some((i) => i.checked) && (
              <button
                onClick={clearCheckedItems}
                className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-white/10 text-ink-muted text-[10px] font-black uppercase tracking-wider hover:text-red-500 cursor-pointer"
              >
                {t('clearChecked')}
              </button>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAddShoppingItem();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={newItemName}
            maxLength={120}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder={t('addShoppingItem')}
            className="flex-1 px-4 py-3 rounded-2xl bg-gray-50 dark:bg-white/5 text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <button
            type="submit"
            className="px-5 py-3 rounded-2xl bg-primary-soft text-primary font-black text-xs uppercase tracking-wider hover:bg-primary hover:text-white transition-all cursor-pointer"
          >
            <Plus size={18} />
          </button>
        </form>

        {shoppingItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[300px] overflow-y-auto">
            {shoppingItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-gray-50 dark:bg-white/5 group"
              >
                <button
                  onClick={() => toggleShoppingItem(item)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-start cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 transition-all ${
                      item.checked ? 'bg-primary text-white' : 'border-2 border-gray-300 dark:border-white/25'
                    }`}
                  >
                    {item.checked && <Check size={12} />}
                  </span>
                  <span className={`text-sm font-semibold truncate ${item.checked ? 'line-through text-ink-muted' : 'text-ink'}`}>
                    {item.name}
                  </span>
                </button>
                <button
                  onClick={() => item.id && removeShoppingItem(item.id)}
                  className="text-ink-muted hover:text-red-500 p-1 cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-ink-muted font-semibold italic">{t('emptyShopping')}</p>
        )}
      </div>

      {/* AI Nutrition Expert */}
      <motion.div
        layout
        className="bg-primary-soft p-8 md:p-10 rounded-[36px] border border-primary/10 relative overflow-hidden"
      >
        <div className="absolute top-0 end-0 p-8 text-primary/10 pointer-events-none">
          <Sparkles size={110} />
        </div>
        <div className="relative z-10 space-y-5">
          <div className="sleek-title !text-primary">
            <span className="sleek-dot"></span> {t('aiExpertTitle')}
          </div>
          <AnimatePresence mode="wait">
            {advice ? (
              <motion.p key="advice" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="text-ink font-bold text-lg md:text-xl leading-relaxed max-w-2xl">
                "{advice}"
              </motion.p>
            ) : (
              <motion.p key="placeholder" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-ink-secondary font-medium text-base italic">
                {mealPlan ? t('aiReadyPrompt') : t('aiEmptyPrompt')}
              </motion.p>
            )}
          </AnimatePresence>
          {adviceError && <p className="text-xs font-bold text-red-500">{adviceError}</p>}
          <button
            disabled={!mealPlan || isGenerating}
            onClick={fetchAdvice}
            className="flex items-center gap-3 px-8 py-4 bg-primary text-white rounded-[22px] font-black uppercase tracking-widest text-[11px] shadow-lg shadow-primary/20 disabled:opacity-50 cursor-pointer"
          >
            {isGenerating ? <><Loader2 className="animate-spin" size={16} /> {t('analyzing')}</> : <><Sparkles size={16} /> {t('analyzePlanBtn')}</>}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
