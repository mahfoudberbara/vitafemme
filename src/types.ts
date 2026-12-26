export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  createdAt: number;
  language?: string;
  currency?: string;
}

export interface BudgetEntry {
  id?: string;
  userId: string;
  amount: number;
  category: string;
  type: 'income' | 'expense';
  description: string;
  date: number;
}

export interface WorkoutRoutine {
  id?: string;
  userId: string;
  title: string;
  category?: string;
  intensity?: string;
  mood?: string;
  exercises: string[];
  duration: number; // in minutes
  calories: number;
  date: number;
}

export interface MealPlan {
  id?: string;
  userId: string;
  breakfast: string;
  lunch: string;
  dinner: string;
  snacks: string;
  date: string; // ISO date string YYYY-MM-DD
}

export type AlarmSoundId = 'chime' | 'bell' | 'zen' | 'pulse';

export interface Alarm {
  id?: string;
  userId: string;
  time: string; // HH:mm
  isActive: boolean;
  label: string;
  days: number[]; // 0-6 (Sun-Sat)
  sound?: AlarmSoundId;
}

export interface WorkoutHistory {
  id?: string;
  userId: string;
  workoutId: string;
  title: string;
  calories: number;
  duration: number;
  date: number;
}

export interface CycleSettings {
  userId: string;
  lastPeriodStart: string; // YYYY-MM-DD
  cycleLength: number; // 21-45
  periodLength: number; // 2-10
  updatedAt: number;
}

export type MoodId = 'radiant' | 'calm' | 'tired' | 'stressed' | 'sensitive';

export interface WellnessLog {
  id?: string;
  userId: string;
  date: string; // YYYY-MM-DD
  mood: MoodId;
  energy: number; // 1-5
  stress: number; // 1-5
  sleepHours: number; // 0-16
  note: string;
}

export interface WaterLog {
  id?: string;
  userId: string;
  date: string; // YYYY-MM-DD
  amountMl: number;
  goalMl: number;
}

export interface ShoppingItem {
  id?: string;
  userId: string;
  name: string;
  category: string;
  checked: boolean;
  createdAt: number;
}

export interface SavingsGoal {
  id?: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  emoji: string;
  createdAt: number;
}

export interface BudgetLimit {
  id?: string;
  userId: string;
  category: string;
  monthlyLimit: number;
}

export interface MealAnalysis {
  dishName: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  tip: string;
}
