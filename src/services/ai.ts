import { auth } from './firebase';
import { MealAnalysis } from '../types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function generateTTS(text: string, language: string = 'English'): Promise<string | null> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/ai/tts', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text, language }),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new Error(errorBody?.error || `TTS request failed (HTTP ${response.status})`);
    }

    const data = (await response.json()) as { audioDataUrl?: string };
    if (data.audioDataUrl) {
      return data.audioDataUrl;
    }
    throw new Error('No audio data generated');
  } catch (error) {
    console.error('TTS Generation error:', error);
    return null;
  }
}

export async function generateWorkoutMusic(mood: string = 'energetic'): Promise<string | null> {
  try {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/ai/music', {
      method: 'POST',
      headers,
      body: JSON.stringify({ mood }),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => null);
      throw new Error(errorBody?.error || `Music request failed (HTTP ${response.status})`);
    }

    const blob = await response.blob();
    if (blob.size === 0) return null;
    return URL.createObjectURL(blob);
  } catch (error) {
    console.error('Music Generation error:', error);
    return null;
  }
}

export async function generateNutritionAdvice(
  mealPlan: {
    breakfast?: string;
    lunch?: string;
    dinner?: string;
    snacks?: string;
  },
  language: string = 'English'
): Promise<string> {
  const headers = await getAuthHeaders();
  const response = await fetch('/api/ai/nutrition-advice', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      language,
      mealPlan: {
        breakfast: mealPlan.breakfast || '',
        lunch: mealPlan.lunch || '',
        dinner: mealPlan.dinner || '',
        snacks: mealPlan.snacks || '',
      },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.error || `Advice request failed (HTTP ${response.status})`);
  }

  const data = (await response.json()) as { text?: string };
  return data.text || '';
}

export async function generateShoppingListAI(
  meals: string,
  language: string = 'English'
): Promise<{ name: string; category: string }[]> {
  const headers = await getAuthHeaders();
  const response = await fetch('/api/ai/shopping-list', {
    method: 'POST',
    headers,
    body: JSON.stringify({ meals, language }),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.error || `Shopping list failed (HTTP ${response.status})`);
  }

  const data = (await response.json()) as { items?: { name: string; category: string }[] };
  return data.items || [];
}

export async function analyzeMealPhotoAI(
  imageBase64: string,
  mimeType: string,
  language: string = 'English'
): Promise<MealAnalysis> {
  const headers = await getAuthHeaders();
  const response = await fetch('/api/ai/analyze-meal-photo', {
    method: 'POST',
    headers,
    body: JSON.stringify({ imageBase64, mimeType, language }),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.error || `Photo analysis failed (HTTP ${response.status})`);
  }

  return (await response.json()) as MealAnalysis;
}

export async function generateCustomWorkoutAI(params: {
  duration: number;
  level: string;
  equipment: string;
  focus: string;
  mood: string;
  language: string;
}): Promise<{
  title: string;
  category: string;
  intensity: string;
  duration: number;
  calories: number;
  mood: string;
  exercises: string[];
}> {
  const headers = await getAuthHeaders();
  const response = await fetch('/api/ai/generate-workout', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.error || `Workout generation failed (HTTP ${response.status})`);
  }

  return await response.json();
}

export async function generateFinanceAdviceAI(params: {
  totalIncome: number;
  totalExpense: number;
  categories: { name: string; value: number }[];
  currency: string;
  language: string;
}): Promise<string> {
  const headers = await getAuthHeaders();
  const response = await fetch('/api/ai/finance-advice', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.error || `Finance advice failed (HTTP ${response.status})`);
  }

  const data = (await response.json()) as { text?: string };
  return data.text || '';
}
