import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI, Modality } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};
const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
const EXPECTED_ISSUER = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

interface AuthenticatedRequest extends Request {
  userId?: string;
  rawBody?: Buffer;
}

const CHARGILY_PLANS = {
  monthly: {
    id: 'monthly',
    name: 'VITA-FEMME Premium (Monthly)',
    amountDzd: 800,
    durationDays: 30,
  },
  annual: {
    id: 'annual',
    name: 'VITA-FEMME Premium (Annual)',
    amountDzd: 5900,
    durationDays: 365,
    discountPercent: 39,
    monthlyEquivalentDzd: 492,
  },
} as const;

type ChargilyPlanId = keyof typeof CHARGILY_PLANS;

const chargilyPriceCache = new Map<string, string>();
const verifiedPaidCheckouts = new Map<string, { userId: string; planId: ChargilyPlanId; paidAt: number }>();

const FREE_DAILY_AI_LIMIT = 5;
const FREE_DAILY_MUSIC_LIMIT = 2;
const FREE_DAILY_TTS_LIMIT = 10;

interface SubscriptionRecord {
  planId: ChargilyPlanId;
  expiresAt: number;
}

interface DailyUsageRecord {
  ai: number;
  music: number;
  tts: number;
}

const activeSubscriptions = new Map<string, SubscriptionRecord>();
const dailyAiUsage = new Map<string, DailyUsageRecord>();

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getUsageKey(userId: string): string {
  return `${userId}:${getUtcDayKey()}`;
}

function getOrCreateUsage(userId: string): DailyUsageRecord {
  const key = getUsageKey(userId);
  let record = dailyAiUsage.get(key);
  if (!record) {
    record = { ai: 0, music: 0, tts: 0 };
    dailyAiUsage.set(key, record);
    if (dailyAiUsage.size > 5000) {
      const todayPrefix = getUtcDayKey();
      for (const k of dailyAiUsage.keys()) {
        if (!k.endsWith(todayPrefix)) dailyAiUsage.delete(k);
      }
    }
  }
  return record;
}

function getActiveSubscription(userId: string): SubscriptionRecord | null {
  const sub = activeSubscriptions.get(userId);
  if (!sub) return null;
  if (sub.expiresAt <= Date.now()) {
    activeSubscriptions.delete(userId);
    return null;
  }
  return sub;
}

function grantPremiumSubscription(userId: string, planId: ChargilyPlanId): SubscriptionRecord {
  const plan = CHARGILY_PLANS[planId];
  const now = Date.now();
  const existing = getActiveSubscription(userId);
  const baseTime = existing ? Math.max(now, existing.expiresAt) : now;
  const record: SubscriptionRecord = {
    planId,
    expiresAt: baseTime + plan.durationDays * 24 * 60 * 60 * 1000,
  };
  activeSubscriptions.set(userId, record);
  return record;
}

function getUserEntitlements(userId: string) {
  const sub = getActiveSubscription(userId);
  const usage = getOrCreateUsage(userId);
  const isPremium = Boolean(sub);
  return {
    tier: isPremium ? 'premium' : 'free',
    isPremium,
    planId: sub?.planId,
    expiresAt: sub?.expiresAt,
    aiUsedToday: usage.ai,
    aiDailyLimit: FREE_DAILY_AI_LIMIT,
    aiRemainingToday: isPremium ? -1 : Math.max(0, FREE_DAILY_AI_LIMIT - usage.ai),
  };
}

function tryConsumeQuota(
  userId: string | undefined,
  kind: 'ai' | 'music' | 'tts',
  res: Response
): boolean {
  if (!userId) return false;
  if (getActiveSubscription(userId)) return true;

  const usage = getOrCreateUsage(userId);
  const limit =
    kind === 'ai' ? FREE_DAILY_AI_LIMIT : kind === 'music' ? FREE_DAILY_MUSIC_LIMIT : FREE_DAILY_TTS_LIMIT;

  if (usage[kind] >= limit) {
    res.status(429).json({
      error:
        kind === 'ai'
          ? `Daily free AI limit reached (${limit}/${limit}). Try again tomorrow or upgrade to Premium.`
          : `Daily free audio limit reached (${limit}/${limit}). Try again tomorrow or upgrade to Premium.`,
      code: 'AI_QUOTA_REACHED',
      aiUsedToday: usage.ai,
      aiDailyLimit: FREE_DAILY_AI_LIMIT,
    });
    return false;
  }

  usage[kind] += 1;
  return true;
}

function refundQuota(userId: string | undefined, kind: 'ai' | 'music' | 'tts'): void {
  if (!userId || getActiveSubscription(userId)) return;
  const usage = dailyAiUsage.get(getUsageKey(userId));
  if (usage && usage[kind] > 0) {
    usage[kind] -= 1;
  }
}

function getChargilyConfig(): { secretKey: string; baseUrl: string; mode: 'test' | 'live' } {
  const secretKey = (process.env.CHARGILY_SECRET_KEY || '').trim();
  const envMode = (process.env.CHARGILY_MODE || '').trim().toLowerCase();
  const mode: 'test' | 'live' =
    envMode === 'live' || secretKey.startsWith('live_sk_') ? 'live' : 'test';
  const baseUrl =
    mode === 'live' ? 'https://pay.chargily.dz/api/v2' : 'https://pay.chargily.net/test/api/v2';
  return { secretKey, baseUrl, mode };
}

function getSafeAppOrigin(req: Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const protoHeader = (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim();
  const proto = protoHeader === 'http' || protoHeader === 'https' ? protoHeader : 'https';
  const rawHost =
    (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() ||
    req.headers.host ||
    'localhost:3000';
  const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : 'localhost:3000';
  return `${proto}://${safeHost}`;
}

function isAllowedChargilyCheckoutUrl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:') return false;
    return parsed.hostname === 'pay.chargily.net' || parsed.hostname === 'pay.chargily.dz' || parsed.hostname.endsWith('.chargily.net') || parsed.hostname.endsWith('.chargily.dz');
  } catch {
    return false;
  }
}

async function ensureChargilyPriceId(
  planId: ChargilyPlanId,
  secretKey: string,
  baseUrl: string,
  mode: 'test' | 'live'
): Promise<string> {
  const cacheKey = `${mode}:${planId}:${CHARGILY_PLANS[planId].amountDzd}`;
  const cached = chargilyPriceCache.get(cacheKey);
  if (cached) return cached;

  const plan = CHARGILY_PLANS[planId];
  const headers = {
    Authorization: `Bearer ${secretKey}`,
    'Content-Type': 'application/json',
  };

  const productRes = await fetch(`${baseUrl}/products`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: plan.name,
      description: `VITA-FEMME Premium access for ${plan.durationDays} days`,
      metadata: { planId },
    }),
  });
  if (!productRes.ok) {
    throw new Error(`Chargily product creation failed (HTTP ${productRes.status})`);
  }
  const productData = (await productRes.json()) as { id?: string };
  if (!productData.id) {
    throw new Error('Chargily did not return a product id');
  }

  const priceRes = await fetch(`${baseUrl}/prices`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      product_id: productData.id,
      amount: plan.amountDzd,
      currency: 'dzd',
      metadata: { planId },
    }),
  });
  if (!priceRes.ok) {
    throw new Error(`Chargily price creation failed (HTTP ${priceRes.status})`);
  }
  const priceData = (await priceRes.json()) as { id?: string };
  if (!priceData.id) {
    throw new Error('Chargily did not return a price id');
  }

  chargilyPriceCache.set(cacheKey, priceData.id);
  return priceData.id;
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;
let certsLastFetchedAt = 0;

async function getFirebaseCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && Object.keys(cachedCerts).length > 0 && now < certsExpiresAt) {
    return cachedCerts;
  }

  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase public keys (HTTP ${response.status})`);
  }

  const certs = (await response.json()) as Record<string, string>;
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = certs;
  certsLastFetchedAt = now;
  certsExpiresAt = now + maxAgeSeconds * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  const raw = Buffer.from(segment, 'base64url').toString('utf-8');
  return JSON.parse(raw) as Record<string, unknown>;
}

async function verifyFirebaseIdToken(token: string): Promise<string> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  const payload = decodeBase64UrlJson(payloadB64);

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Invalid token header');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.iss !== EXPECTED_ISSUER) {
    throw new Error('Invalid token issuer');
  }
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token audience');
  }
  if (typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Invalid token subject');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 60) {
    throw new Error('Token expired');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Token issued in the future');
  }

  let certs = await getFirebaseCerts(false);
  let cert = certs[header.kid];
  if (!cert && Date.now() - certsLastFetchedAt > 60_000) {
    certs = await getFirebaseCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Unknown signing key');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValid = verifier.verify(cert, Buffer.from(signatureB64, 'base64url'));
  if (!isValid) {
    throw new Error('Invalid token signature');
  }

  return payload.sub;
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    req.userId = await verifyFirebaseIdToken(token);
    next();
  } catch (error) {
    console.warn('Auth verification failed:', error instanceof Error ? error.message : 'Unknown error');
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

let cachedAi: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('GEMINI_API_KEY is not configured on the server.');
    (err as Error & { status?: number }).status = 500;
    throw err;
  }
  if (!cachedAi || cachedApiKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedApiKey = apiKey;
  }
  return cachedAi;
}

function getErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status <= 599) {
      return status;
    }
  }
  return 502;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function sanitizeTextField(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

function parseJsonFromModel<T>(rawText: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

async function startServer() {
  const app = express();
  app.use(
    express.json({
      limit: '8mb',
      verify: (req, _res, buf) => {
        (req as AuthenticatedRequest).rawBody = buf;
      },
    })
  );

  app.post('/api/ai/tts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const text = sanitizeTextField(req.body?.text, 2000);
    const language = sanitizeTextField(req.body?.language, 40) || 'English';
    if (!text) {
      res.status(400).json({ error: 'text is required' });
      return;
    }

    if (!tryConsumeQuota(req.userId, 'tts', res)) return;

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-tts-preview',
        contents: [{ parts: [{ text: `Speak in a warm, encouraging, gentle coach voice in ${language}: ${text}` }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        refundQuota(req.userId, 'tts');
        res.status(502).json({ error: 'No audio data generated' });
        return;
      }

      res.json({ audioDataUrl: `data:audio/wav;base64,${base64Audio}` });
    } catch (error) {
      refundQuota(req.userId, 'tts');
      console.error('TTS Generation error:', getErrorMessage(error, 'Unknown error'));
      res.status(getErrorStatus(error)).json({
        error: getErrorMessage(error, 'Failed to generate speech audio'),
      });
    }
  });

  app.post('/api/ai/music', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawMood = sanitizeTextField(req.body?.mood, 100);
    const mood = rawMood || 'energetic';

    if (!tryConsumeQuota(req.userId, 'music', res)) return;

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContentStream({
        model: 'lyria-3-clip-preview',
        contents: `Generate a 30-second instrumental workout track for home fitness. Mood: ${mood}, motivating, steady beat.`,
        config: {
          // @ts-ignore responseModalities audio clip support
          responseModalities: [Modality.AUDIO],
        },
      });

      const chunks: Buffer[] = [];
      let mimeType = 'audio/wav';
      let hasMimeType = false;

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (
              !hasMimeType &&
              typeof part.inlineData.mimeType === 'string' &&
              part.inlineData.mimeType.startsWith('audio/')
            ) {
              mimeType = part.inlineData.mimeType;
              hasMimeType = true;
            }
            chunks.push(Buffer.from(part.inlineData.data, 'base64'));
          }
        }
      }

      if (chunks.length === 0) {
        refundQuota(req.userId, 'music');
        res.status(502).json({ error: 'No music audio generated' });
        return;
      }

      const audioBuffer = Buffer.concat(chunks);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', 'no-store');
      res.send(audioBuffer);
    } catch (error) {
      refundQuota(req.userId, 'music');
      console.error('Music Generation error:', getErrorMessage(error, 'Unknown error'));
      res.status(getErrorStatus(error)).json({
        error: getErrorMessage(error, 'Failed to generate workout music'),
      });
    }
  });

  app.post('/api/ai/nutrition-advice', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const mealPlan = req.body?.mealPlan;
    const language = sanitizeTextField(req.body?.language, 40) || 'English';
    if (!mealPlan || typeof mealPlan !== 'object') {
      res.status(400).json({ error: 'mealPlan is required' });
      return;
    }

    const breakfast = sanitizeTextField(mealPlan.breakfast, 500);
    const lunch = sanitizeTextField(mealPlan.lunch, 500);
    const dinner = sanitizeTextField(mealPlan.dinner, 500);
    const snacks = sanitizeTextField(mealPlan.snacks, 500);

    if (!tryConsumeQuota(req.userId, 'ai', res)) return;

    try {
      const ai = getGeminiClient();
      const prompt = `As a women's sports nutrition expert, analyze this daily meal plan and give a concise, warm, encouraging tip (maximum 2 sentences). Respond strictly in ${language}.
Breakfast: ${breakfast}
Lunch: ${lunch}
Dinner: ${dinner}
Snacks: ${snacks}`;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
      });

      res.json({ text: response.text ?? '' });
    } catch (error) {
      refundQuota(req.userId, 'ai');
      console.error('Advice Generation error:', getErrorMessage(error, 'Unknown error'));
      res.status(getErrorStatus(error)).json({
        error: getErrorMessage(error, 'Failed to generate nutrition advice'),
      });
    }
  });

  app.post('/api/ai/shopping-list', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const meals = sanitizeTextField(req.body?.meals, 2500);
    const language = sanitizeTextField(req.body?.language, 40) || 'English';
    if (!meals) {
      res.status(400).json({ error: 'meals text is required' });
      return;
    }

    if (!tryConsumeQuota(req.userId, 'ai', res)) return;

    try {
      const ai = getGeminiClient();
      const prompt = `Extract a practical grocery shopping list (8 to 15 concise items) from these planned meals. Respond strictly as a valid JSON array of objects with keys "name" (string) and "category" (string). Write all names and categories in ${language}. No markdown fences.
Meals: ${meals}`;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      });

      const parsed = parseJsonFromModel<unknown>(response.text || '[]');
      const items = Array.isArray(parsed)
        ? parsed
            .filter((item): item is { name: unknown; category?: unknown } => Boolean(item && typeof item === 'object'))
            .map((item) => ({
              name: sanitizeTextField(item.name, 100),
              category: sanitizeTextField(item.category, 50) || 'General',
            }))
            .filter((item) => item.name.length > 0)
            .slice(0, 20)
        : [];

      res.json({ items });
    } catch (error) {
      refundQuota(req.userId, 'ai');
      console.error('Shopping List error:', getErrorMessage(error, 'Unknown error'));
      res.status(getErrorStatus(error)).json({
        error: getErrorMessage(error, 'Failed to generate shopping list'),
      });
    }
  });

  app.post('/api/ai/analyze-meal-photo', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const mimeType = sanitizeTextField(req.body?.mimeType, 40).toLowerCase();
    const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const language = sanitizeTextField(req.body?.language, 40) || 'English';

    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      res.status(400).json({ error: 'Unsupported image format. Use JPEG, PNG, or WebP.' });
      return;
    }

    const cleanBase64 = rawBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
    if (!cleanBase64) {
      res.status(400).json({ error: 'Image data is required' });
      return;
    }

    const approxBytes = Math.ceil((cleanBase64.length * 3) / 4);
    if (approxBytes > MAX_IMAGE_BYTES) {
      res.status(400).json({ error: 'Image exceeds 4MB limit' });
      return;
    }

    if (!tryConsumeQuota(req.userId, 'ai', res)) return;

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType,
            },
          },
          {
            text: `Analyze this meal photo and estimate nutrition. Respond strictly as valid JSON with keys: "dishName" (string), "calories" (number), "protein" (number grams), "carbs" (number grams), "fat" (number grams), "tip" (short 1-sentence encouraging wellness tip). Write "dishName" and "tip" in ${language}. No markdown fences.`,
          },
        ],
        config: { responseMimeType: 'application/json' },
      });

      const parsed = parseJsonFromModel<Record<string, unknown>>(response.text || '{}');
      res.json({
        dishName: sanitizeTextField(parsed.dishName, 120) || 'Meal',
        calories: Math.max(0, Math.round(Number(parsed.calories) || 0)),
        protein: Math.max(0, Math.round(Number(parsed.protein) || 0)),
        carbs: Math.max(0, Math.round(Number(parsed.carbs) || 0)),
        fat: Math.max(0, Math.round(Number(parsed.fat) || 0)),
        tip: sanitizeTextField(parsed.tip, 280),
      });
    } catch (error) {
      refundQuota(req.userId, 'ai');
      console.error('Meal Photo Analysis error:', getErrorMessage(error, 'Unknown error'));
      res.status(getErrorStatus(error)).json({
        error: getErrorMessage(error, 'Failed to analyze meal photo'),
      });
    }
  });

  app.post('/api/ai/generate-workout', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const duration = Math.min(90, Math.max(5, Math.round(Number(req.body?.duration) || 20)));
    const level = sanitizeTextField(req.body?.level, 40) || 'Intermediate';
    const equipment = sanitizeTextField(req.body?.equipment, 60) || 'No equipment';
    const focus = sanitizeTextField(req.body?.focus, 60) || 'Full body';
    const mood = sanitizeTextField(req.body?.mood, 40) || 'energetic';
    const language = sanitizeTextField(req.body?.language, 40) || 'English';

    if (!tryConsumeQuota(req.userId, 'ai', res)) return;

    try {
      const ai = getGeminiClient();
      const prompt = `Create a home workout tailored for women.
Duration: ${duration} minutes
Level: ${level}
Equipment: ${equipment}
Focus: ${focus}

Respond strictly as valid JSON with keys:
- "title" (string, short catchy title in ${language})
- "category" (string, short label in ${language})
- "intensity" (string, short label in ${language})
- "calories" (number, realistic estimated calories burned)
- "exercises" (array of 5 to 8 concise exercise names in ${language})
No markdown fences.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      });

      const parsed = parseJsonFromModel<Record<string, unknown>>(response.text || '{}');
      const exercises = Array.isArray(parsed.exercises)
        ? parsed.exercises
            .map((e) => sanitizeTextField(e, 80))
            .filter((e) => e.length > 0)
            .slice(0, 12)
        : [];

      if (exercises.length === 0) {
        refundQuota(req.userId, 'ai');
        res.status(502).json({ error: 'No exercises generated' });
        return;
      }

      res.json({
        title: sanitizeTextField(parsed.title, 100) || focus,
        category: sanitizeTextField(parsed.category, 50) || focus,
        intensity: sanitizeTextField(parsed.intensity, 30) || level,
        duration,
        calories: Math.max(30, Math.min(2000, Math.round(Number(parsed.calories) || duration * 8))),
        mood,
        exercises,
      });
    } catch (error) {
      refundQuota(req.userId, 'ai');
      console.error('Workout Generation error:', getErrorMessage(error, 'Unknown error'));
      res.status(getErrorStatus(error)).json({
        error: getErrorMessage(error, 'Failed to generate workout'),
      });
    }
  });

  app.post('/api/ai/finance-advice', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const totalIncome = Number(req.body?.totalIncome) || 0;
    const totalExpense = Number(req.body?.totalExpense) || 0;
    const currency = sanitizeTextField(req.body?.currency, 10) || 'USD';
    const language = sanitizeTextField(req.body?.language, 40) || 'English';
    const rawCategories = Array.isArray(req.body?.categories) ? req.body.categories : [];
    const categoriesSummary = rawCategories
      .slice(0, 12)
      .map((c: unknown) => {
        if (!c || typeof c !== 'object') return '';
        const item = c as { name?: unknown; value?: unknown };
        const name = sanitizeTextField(item.name, 40);
        const val = Number(item.value) || 0;
        return name ? `${name}: ${val} ${currency}` : '';
      })
      .filter(Boolean)
      .join(', ');

    if (!tryConsumeQuota(req.userId, 'ai', res)) return;

    try {
      const ai = getGeminiClient();
      const prompt = `As a supportive personal finance coach for women, analyze this budget snapshot and give 2 practical, encouraging tips to save more (max 3 short sentences). Respond strictly in ${language}.
Total Income: ${totalIncome} ${currency}
Total Expenses: ${totalExpense} ${currency}
Net Balance: ${totalIncome - totalExpense} ${currency}
Spending by category: ${categoriesSummary || 'None logged yet'}`;

      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
      });

      res.json({ text: response.text ?? '' });
    } catch (error) {
      refundQuota(req.userId, 'ai');
      console.error('Finance Advice error:', getErrorMessage(error, 'Unknown error'));
      res.status(getErrorStatus(error)).json({
        error: getErrorMessage(error, 'Failed to generate finance advice'),
      });
    }
  });

  app.get('/api/account/entitlements', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (!req.userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    res.json(getUserEntitlements(req.userId));
  });

  app.get('/api/payments/chargily/config', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    const { secretKey, mode } = getChargilyConfig();
    res.json({
      configured: Boolean(secretKey),
      mode,
      plans: Object.values(CHARGILY_PLANS),
    });
  });

  app.post('/api/payments/chargily/checkout', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { secretKey, baseUrl, mode } = getChargilyConfig();
    if (!secretKey) {
      res.status(503).json({
        error: 'CHARGILY_SECRET_KEY is not configured on the server. Add it in Settings -> Secrets.',
      });
      return;
    }

    const planId = sanitizeTextField(req.body?.planId, 20) as ChargilyPlanId;
    if (!(planId in CHARGILY_PLANS)) {
      res.status(400).json({ error: 'Invalid plan selected.' });
      return;
    }

    const rawLocale = sanitizeTextField(req.body?.locale, 10).toLowerCase();
    const locale: 'fr' | 'ar' | 'en' = rawLocale === 'fr' ? 'fr' : rawLocale === 'ar' ? 'ar' : 'en';
    const origin = getSafeAppOrigin(req);

    try {
      const priceId = await ensureChargilyPriceId(planId, secretKey, baseUrl, mode);
      const checkoutRes = await fetch(`${baseUrl}/checkouts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items: [{ price: priceId, quantity: 1 }],
          success_url: `${origin}/?payment=success`,
          failure_url: `${origin}/?payment=cancelled`,
          webhook_endpoint: `${origin}/api/payments/chargily/webhook`,
          locale,
          metadata: {
            userId: req.userId,
            planId,
          },
        }),
      });

      if (!checkoutRes.ok) {
        const errText = await checkoutRes.text();
        console.error('Chargily checkout error:', checkoutRes.status, errText.slice(0, 300));
        res.status(502).json({ error: 'Failed to create Chargily checkout session.' });
        return;
      }

      const data = (await checkoutRes.json()) as { id?: string; checkout_url?: string };
      if (!data.id || !data.checkout_url || !isAllowedChargilyCheckoutUrl(data.checkout_url)) {
        res.status(502).json({ error: 'Invalid checkout URL returned by Chargily.' });
        return;
      }

      res.json({ checkoutId: data.id, checkoutUrl: data.checkout_url, mode });
    } catch (error) {
      console.error('Chargily checkout exception:', getErrorMessage(error, 'Unknown error'));
      res.status(502).json({ error: 'Unable to reach Chargily Pay right now.' });
    }
  });

  app.get('/api/payments/chargily/verify/:checkoutId', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const checkoutId = sanitizeTextField(req.params.checkoutId, 64);
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(checkoutId)) {
      res.status(400).json({ error: 'Invalid checkout ID.' });
      return;
    }

    const cached = verifiedPaidCheckouts.get(checkoutId);
    if (cached && cached.userId === req.userId) {
      res.json({ status: 'paid', planId: cached.planId, paidAt: cached.paidAt });
      return;
    }

    const { secretKey, baseUrl } = getChargilyConfig();
    if (!secretKey) {
      res.status(503).json({ error: 'CHARGILY_SECRET_KEY is not configured on the server.' });
      return;
    }

    try {
      const verifyRes = await fetch(`${baseUrl}/checkouts/${encodeURIComponent(checkoutId)}`, {
        headers: { Authorization: `Bearer ${secretKey}` },
      });
      if (!verifyRes.ok) {
        res.status(404).json({ error: 'Checkout not found.' });
        return;
      }

      const data = (await verifyRes.json()) as {
        status?: string;
        metadata?: { userId?: string; planId?: string };
      };
      if (data.metadata?.userId && data.metadata.userId !== req.userId) {
        res.status(403).json({ error: 'This checkout does not belong to your account.' });
        return;
      }

      const status = data.status === 'paid' ? 'paid' : data.status || 'pending';
      if (status === 'paid' && data.metadata?.userId === req.userId) {
        const planId: ChargilyPlanId =
          data.metadata.planId && data.metadata.planId in CHARGILY_PLANS
            ? (data.metadata.planId as ChargilyPlanId)
            : 'monthly';
        verifiedPaidCheckouts.set(checkoutId, { userId: req.userId, planId, paidAt: Date.now() });
        const sub = grantPremiumSubscription(req.userId, planId);
        res.json({ status: 'paid', planId, expiresAt: sub.expiresAt });
        return;
      }

      res.json({ status });
    } catch (error) {
      console.error('Chargily verify error:', getErrorMessage(error, 'Unknown error'));
      res.status(502).json({ error: 'Unable to verify payment status.' });
    }
  });

  app.post('/api/payments/chargily/webhook', (req: AuthenticatedRequest, res: Response) => {
    const { secretKey } = getChargilyConfig();
    if (!secretKey || !req.rawBody) {
      res.status(400).json({ error: 'Webhook unavailable' });
      return;
    }

    const receivedSig = typeof req.headers.signature === 'string' ? req.headers.signature.trim() : '';
    const computedSig = crypto.createHmac('sha256', secretKey).update(req.rawBody).digest('hex');

    const sigBuf = Buffer.from(receivedSig, 'utf-8');
    const compBuf = Buffer.from(computedSig, 'utf-8');
    if (sigBuf.length !== compBuf.length || !crypto.timingSafeEqual(sigBuf, compBuf)) {
      res.status(401).json({ error: 'Invalid webhook signature' });
      return;
    }

    const eventType = req.body?.type;
    const checkout = req.body?.data;
    if (eventType === 'checkout.paid' && checkout?.id && checkout?.metadata?.userId) {
      const planId: ChargilyPlanId =
        typeof checkout.metadata.planId === 'string' && checkout.metadata.planId in CHARGILY_PLANS
          ? (checkout.metadata.planId as ChargilyPlanId)
          : 'monthly';
      const userId = String(checkout.metadata.userId);
      verifiedPaidCheckouts.set(String(checkout.id), {
        userId,
        planId,
        paidAt: Date.now(),
      });
      grantPremiumSubscription(userId, planId);
    }

    res.status(200).json({ received: true });
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
