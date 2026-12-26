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
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load payment configuration.');
  return data as ChargilyConfigResponse;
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
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to create checkout session.');
  return data as { checkoutId: string; checkoutUrl: string; mode: 'test' | 'live' };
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

export async function fetchEntitlements(): Promise<AccountEntitlements> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/account/entitlements', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load account status.');
  return data as AccountEntitlements;
}

export async function verifyChargilyCheckout(
  checkoutId: string
): Promise<{ status: string; planId?: string; expiresAt?: number }> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/payments/chargily/verify/${encodeURIComponent(checkoutId)}`, {
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to verify payment.');
  return data as { status: string; planId?: string; expiresAt?: number };
}
