import { User } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, increment } from 'firebase/firestore';
import { db } from './firebase';

export const SITE_ADMIN_EMAIL = 'mahfoudhberbara@gmail.com';

export interface SiteVisitorRecord {
  uid: string;
  displayName?: string;
  email: string;
  photoURL?: string;
  language?: string;
  host?: string;
  visits: number;
  createdAt: number;
  lastVisitAt: number;
}

export interface DailyVisitStatRecord {
  date: string;
  visits: number;
  signedInVisits: number;
  updatedAt: number;
}

export function isSiteAdminUser(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  return user.email.toLowerCase() === SITE_ADMIN_EMAIL && user.emailVerified;
}

function getTodayKey(): string {
  return new Date().toISOString().split('T')[0];
}

function getHostName(): string {
  if (typeof window === 'undefined') return 'unknown';
  return (window.location.hostname || 'unknown').slice(0, 120);
}

/**
 * Counts one site visit per browser session into site_stats/{YYYY-MM-DD}.
 * Never stores personal info for non-signed-in visitors.
 */
export async function trackPageVisit(): Promise<void> {
  if (typeof window === 'undefined') return;
  const today = getTodayKey();
  const flagKey = `vf_visit_counted_${today}`;
  try {
    if (sessionStorage.getItem(flagKey) === '1') return;
    sessionStorage.setItem(flagKey, '1');
  } catch {
    // proceed even if sessionStorage is restricted
  }

  try {
    const statRef = doc(db, 'site_stats', today);
    await setDoc(
      statRef,
      {
        date: today,
        visits: increment(1),
        signedInVisits: increment(0),
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  } catch {
    // fail silently so analytics never interrupts UX
    try {
      sessionStorage.removeItem(flagKey);
    } catch {
      // ignore
    }
  }
}

/**
 * Logs a signed-in visitor's presence and increments their visit counter
 * once per browser session.
 */
export async function trackSignedInVisitor(user: User, language: string): Promise<void> {
  if (typeof window === 'undefined' || !user?.uid || !user.email) return;
  const today = getTodayKey();
  const flagKey = `vf_visitor_logged_${user.uid}_${today}`;
  try {
    if (sessionStorage.getItem(flagKey) === '1') return;
    sessionStorage.setItem(flagKey, '1');
  } catch {
    // proceed even if sessionStorage is restricted
  }

  const now = Date.now();
  const host = getHostName();
  const lang = (language || 'en').slice(0, 12);

  try {
    const visitorRef = doc(db, 'site_visitors', user.uid);
    const snap = await getDoc(visitorRef);

    if (!snap.exists()) {
      await setDoc(visitorRef, {
        uid: user.uid,
        displayName: (user.displayName || 'Member').slice(0, 120),
        email: user.email.slice(0, 200),
        photoURL: (user.photoURL || '').slice(0, 500),
        language: lang,
        host,
        visits: 1,
        createdAt: now,
        lastVisitAt: now,
      });
    } else {
      await updateDoc(visitorRef, {
        displayName: (user.displayName || 'Member').slice(0, 120),
        email: user.email.slice(0, 200),
        photoURL: (user.photoURL || '').slice(0, 500),
        language: lang,
        host,
        visits: increment(1),
        lastVisitAt: now,
      });
    }

    const statRef = doc(db, 'site_stats', today);
    await setDoc(
      statRef,
      {
        date: today,
        visits: increment(0),
        signedInVisits: increment(1),
        updatedAt: now,
      },
      { merge: true }
    );
  } catch {
    try {
      sessionStorage.removeItem(flagKey);
    } catch {
      // ignore
    }
  }
}
