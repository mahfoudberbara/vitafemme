import { auth } from './firebase';

export type ChargilyPlanId = 'monthly' | 'annual';

export interface ChargilyPlan {
  id: ChargilyPlanId;
  name: string;
  amountDzd: number;
  durationDays: number;
  discountPercent?: number;
  monthlyEquivalentDzd?: number;
}

export interface ChargilyConfigResponse {
  configured: boolean;
  mode: 'test' | 'live';
  plans: ChargilyPlan[];
  apiUnavailable?: boolean;
}

export interface InternationalPlan {
  id: ChargilyPlanId;
  amountUsd: number;
  durationDays: number;
  discountPercent?: number;
  monthlyEquivalentUsd?: number;
  fullYearUsd?: number;
}

export const INTERNATIONAL_PLANS: InternationalPlan[] = [
  { id: 'monthly', amountUsd: 7.99, durationDays: 30 },
  {
    id: 'annual',
    amountUsd: 47.99,
    durationDays: 365,
    discountPercent: 50,
    monthlyEquivalentUsd: 4.0,
    fullYearUsd: 95.88,
  },
];

function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getInternationalCheckoutUrl(planId: ChargilyPlanId): string | null {
  const env = import.meta.env as Record<string, string | undefined>;
  const raw =
    planId === 'annual' ? env.VITE_CHECKOUT_ANNUAL_URL : env.VITE_CHECKOUT_MONTHLY_URL;
  return sanitizeHttpsUrl(raw);
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchChargilyConfig(): Promise<ChargilyConfigResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/chargily/config', { headers });
  const data = await parseJsonSafe<ChargilyConfigResponse & { error?: string }>(res);
  if (!data) {
    return {
      configured: false,
      mode: 'live',
      plans: [],
      apiUnavailable: true,
    };
  }
  if (!res.ok) throw new Error(data.error || 'Failed to load payment configuration.');
  return data;
}

export async function createChargilyCheckout(
  planId: ChargilyPlanId,
  locale: string
): Promise<{ checkoutId: string; checkoutUrl: string; mode: 'test' | 'live' }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/payments/chargily/checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify({ planId, locale }),
  });
  const data = await parseJsonSafe<{
    checkoutId?: string;
    checkoutUrl?: string;
    mode?: 'test' | 'live';
    error?: string;
  }>(res);
  if (!data || !res.ok || !data.checkoutId || !data.checkoutUrl) {
    throw new Error(data?.error || 'Payment server is unavailable on this deployment.');
  }
  return {
    checkoutId: data.checkoutId,
    checkoutUrl: data.checkoutUrl,
    mode: data.mode || 'test',
  };
}

export interface AccountEntitlements {
  tier: 'free' | 'premium';
  isPremium: boolean;
  planId?: ChargilyPlanId;
  expiresAt?: number;
  aiUsedToday: number;
  aiDailyLimit: number;
  aiRemainingToday: number;
}

export async function fetchEntitlements(): Promise<AccountEntitlements | null> {
  try {
    const headers = await getAuthHeaders();
    const res = await fetch('/api/account/entitlements', { headers });
    const data = await parseJsonSafe<AccountEntitlements & { error?: string }>(res);
    if (!data || !res.ok) return null;
    return data;
  } catch {
    return null;
  }
}

export async function verifyChargilyCheckout(
  checkoutId: string
): Promise<{ status: string; planId?: string; expiresAt?: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/payments/chargily/verify/${encodeURIComponent(checkoutId)}`, {
    headers,
  });
  const data = await parseJsonSafe<{
    status?: string;
    planId?: string;
    expiresAt?: number;
    error?: string;
  }>(res);
  if (!data || !res.ok || !data.status) {
    throw new Error(data?.error || 'Failed to verify payment.');
  }
  return {
    status: data.status,
    planId: data.planId,
    expiresAt: data.expiresAt,
  };
}
