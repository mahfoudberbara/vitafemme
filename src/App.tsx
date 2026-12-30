/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { auth, db, signInWithGoogle, logout } from './services/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, query, where, onSnapshot, limit } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  Wallet,
  Dumbbell,
  Utensils,
  LayoutDashboard,
  CalendarHeart,
  LogOut,
  User as UserIcon,
  Moon,
  Sun,
  Menu,
  X,
} from 'lucide-react';
import { useApp } from './contexts/AppContext';
import { Alarm } from './types';
import { playAlarmSound } from './utils/sounds';
import { trackPageVisit, trackSignedInVisitor } from './services/analytics';
import LanguageSelector from './components/LanguageSelector';

import Dashboard from './components/Dashboard';
import Wellness from './components/Wellness';
import Budget from './components/Budget';
import Fitness from './components/Fitness';
import Nutrition from './components/Nutrition';
import Alarms from './components/Alarms';
import Profile from './components/Profile';
import WelcomeLanding from './components/WelcomeLanding';

type Tab = 'dashboard' | 'wellness' | 'budget' | 'fitness' | 'nutrition' | 'alarms' | 'profile';

export default function App() {
  const { t, darkMode, toggleDarkMode, notificationsEnabled, hydrationReminder, language } = useApp();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('payment')) {
      return 'profile';
    }
    return 'dashboard';
  });
  const [wellnessTool, setWellnessTool] = useState<'cycle' | 'breathing' | 'habits' | 'calculators'>('cycle');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [ringingAlarm, setRingingAlarm] = useState<Alarm | null>(null);
  const lastTriggeredRef = useRef<string>('');
  const lastHydrationRef = useRef<number>(Date.now());

  useEffect(() => {
    void trackPageVisit();
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (user) {
      void trackSignedInVisitor(user, language);
    }
  }, [user, language]);

  useEffect(() => {
    if (!user) {
      setAlarms([]);
      return;
    }
    const q = query(collection(db, 'alarms'), where('userId', '==', user.uid), limit(50));
    const unsub = onSnapshot(q, (snap) => {
      setAlarms(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Alarm)));
    });
    return unsub;
  }, [user]);

  // Global gentle alarm & hydration reminder checker
  useEffect(() => {
    if (!user) return;
    const interval = window.setInterval(() => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentHM = `${hh}:${mm}`;
      const day = now.getDay();
      const stamp = `${now.toDateString()}_${currentHM}`;

      for (const alarm of alarms) {
        if (!alarm.isActive) continue;
        const activeDays = Array.isArray(alarm.days) ? alarm.days : [];
        if (activeDays.length > 0 && !activeDays.includes(day)) continue;
        if (alarm.time === currentHM && lastTriggeredRef.current !== `${alarm.id}_${stamp}`) {
          lastTriggeredRef.current = `${alarm.id}_${stamp}`;
          setRingingAlarm(alarm);
          playAlarmSound(alarm.sound || 'chime');
          if (notificationsEnabled && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(`VITA-FEMME — ${alarm.label}`, { body: t('alarmRinging') });
          }
          break;
        }
      }

      if (hydrationReminder && Date.now() - lastHydrationRef.current >= 2 * 60 * 60 * 1000) {
        lastHydrationRef.current = Date.now();
        if (notificationsEnabled && 'Notification' in window && Notification.permission === 'granted') {
          new Notification('VITA-FEMME', { body: t('waterGoal') });
        }
      }
    }, 15_000);

    return () => window.clearInterval(interval);
  }, [user, alarms, notificationsEnabled, hydrationReminder, t]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-bg">
        <motion.div
          animate={{ scale: [0.95, 1, 0.95], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="text-primary text-2xl font-black uppercase tracking-widest"
        >
          VITA-FEMME
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return <WelcomeLanding onSignIn={signInWithGoogle} />;
  }

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard': return (
        <Dashboard
          user={user}
          setActiveTab={setActiveTab}
          openWellnessTool={(tool) => {
            setWellnessTool(tool);
            setActiveTab('wellness');
          }}
        />
      );
      case 'wellness': return <Wellness user={user} initialTool={wellnessTool} />;
      case 'budget': return <Budget user={user} />;
      case 'fitness': return <Fitness user={user} />;
      case 'nutrition': return <Nutrition user={user} />;
      case 'alarms': return <Alarms user={user} />;
      case 'profile': return <Profile user={user} />;
    }
  };

  const navItems: { id: Tab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: t('navHome'), icon: LayoutDashboard },
    { id: 'wellness', label: t('navWellness'), icon: CalendarHeart },
    { id: 'fitness', label: t('navFitness'), icon: Dumbbell },
    { id: 'nutrition', label: t('navNutrition'), icon: Utensils },
    { id: 'alarms', label: t('navAlarms'), icon: Bell },
    { id: 'budget', label: t('navBudget'), icon: Wallet },
    { id: 'profile', label: t('navProfile'), icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#FDF8F7] dark:bg-[#171213] pb-24 md:pb-0 md:pl-72 rtl:md:pl-0 rtl:md:pr-72 flex flex-col font-sans">
      {/* Ringing Alarm Banner */}
      <AnimatePresence>
        {ringingAlarm && (
          <motion.div
            initial={{ y: -80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -80, opacity: 0 }}
            className="fixed top-4 inset-x-4 md:start-80 md:end-8 z-[130] bg-primary text-white rounded-3xl p-5 shadow-2xl flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3">
              <Bell className="animate-bounce" size={24} />
              <div>
                <p className="font-black text-base">{ringingAlarm.label}</p>
                <p className="text-xs opacity-90">{ringingAlarm.time} — {t('alarmRinging')}</p>
              </div>
            </div>
            <button
              onClick={() => setRingingAlarm(null)}
              className="px-5 py-2.5 rounded-2xl bg-white text-primary font-black text-xs uppercase tracking-wider cursor-pointer"
            >
              {t('dismissAlarm')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sidebar - Desktop (classic left sidebar restored with full keyboard scroll/nav) */}
      <nav
        tabIndex={0}
        aria-label={t('navMainLabel')}
        onKeyDown={(e) => {
          const target = e.target as HTMLElement | null;
          if (
            target &&
            (target.tagName === 'INPUT' ||
              target.tagName === 'TEXTAREA' ||
              target.tagName === 'SELECT' ||
              target.closest('.fixed.inset-0'))
          ) {
            return;
          }
          const nav = e.currentTarget as HTMLElement;
          const items = (Array.from(nav.querySelectorAll('button:not([disabled])')) as HTMLButtonElement[]).filter(
            (btn) => !btn.closest('.fixed.inset-0')
          );
          if (e.key === 'PageDown') {
            e.preventDefault();
            nav.scrollBy({ top: Math.max(120, Math.floor(nav.clientHeight * 0.8)), behavior: 'smooth' });
            return;
          }
          if (e.key === 'PageUp') {
            e.preventDefault();
            nav.scrollBy({ top: -Math.max(120, Math.floor(nav.clientHeight * 0.8)), behavior: 'smooth' });
            return;
          }
          if (items.length === 0) return;
          const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            const nextIdx = currentIdx < 0 ? 0 : Math.min(items.length - 1, currentIdx + 1);
            items[nextIdx].focus();
            items[nextIdx].scrollIntoView({ block: 'nearest' });
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prevIdx = currentIdx < 0 ? items.length - 1 : Math.max(0, currentIdx - 1);
            items[prevIdx].focus();
            items[prevIdx].scrollIntoView({ block: 'nearest' });
          } else if (e.key === 'Home') {
            e.preventDefault();
            items[0].focus();
            nav.scrollTo({ top: 0, behavior: 'smooth' });
          } else if (e.key === 'End') {
            e.preventDefault();
            items[items.length - 1].focus();
            nav.scrollTo({ top: nav.scrollHeight, behavior: 'smooth' });
          }
        }}
        className="hidden md:flex fixed left-0 rtl:left-auto rtl:right-0 top-0 h-full w-72 flex-col bg-white dark:bg-[#231C1E] border-r rtl:border-r-0 rtl:border-l border-[#F0E6E4] dark:border-white/10 p-7 z-50 shadow-[4px_0_24px_rgba(30,12,10,0.02)] overflow-y-auto overscroll-contain focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
      >
        <div className="mb-6 flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-black text-primary tracking-tighter uppercase">VITA-FEMME</h1>
            <p className="text-[9px] font-black text-ink-muted uppercase tracking-widest mt-1">{t('byCreator')}</p>
          </div>
          <button
            onClick={toggleDarkMode}
            aria-label={darkMode ? t('lightMode') : t('darkMode')}
            className="p-2.5 rounded-xl bg-gray-50 dark:bg-white/5 text-ink hover:bg-primary-soft hover:text-primary transition-all cursor-pointer"
          >
            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>

        <div className="mb-5">
          <LanguageSelector variant="full" />
        </div>

        <div className="flex-1 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-4 px-6 py-3.5 rounded-[22px] transition-all group cursor-pointer ${
                activeTab === item.id
                  ? 'bg-primary text-white shadow-lg shadow-primary/20 font-black'
                  : 'text-gray-500 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-white/5 font-bold'
              } text-[11px] tracking-widest uppercase`}
            >
              <item.icon size={20} className={activeTab === item.id ? 'text-white' : 'text-gray-300 dark:text-gray-500 group-hover:text-gray-500 transition-colors'} />
              {item.label}
            </button>
          ))}
        </div>

        <div className="pt-6 mt-6 border-t border-gray-100 dark:border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="w-full flex items-center gap-4 mb-4 cursor-pointer group text-start rounded-2xl p-1 -m-1 hover:bg-gray-50 dark:hover:bg-white/5 transition-colors"
          >
            <img
              src={user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.uid}`}
              className="w-11 h-11 rounded-[18px] border-2 border-primary-soft shadow-inner group-hover:scale-110 transition-transform shrink-0"
              alt={t('navProfile')}
              referrerPolicy="no-referrer"
            />
            <div className="truncate">
              <p className="text-sm font-black text-ink group-hover:text-primary transition-colors truncate tracking-tight">{user.displayName}</p>
              <p className="text-[10px] text-ink-muted font-bold truncate uppercase tracking-widest">{t('premium')}</p>
            </div>
          </button>
          <button
            onClick={logout}
            className="w-full flex items-center gap-4 px-6 py-3.5 rounded-[22px] text-gray-500 dark:text-gray-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all font-black text-[10px] tracking-widest uppercase cursor-pointer"
          >
            <LogOut size={18} />
            {t('logout')}
          </button>
        </div>
      </nav>

      {/* Mobile / Narrow Slide-Over Left Menu Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 z-[115] flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/45 backdrop-blur-sm"
            />
            <motion.nav
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="relative w-72 max-w-[82vw] h-full bg-white dark:bg-[#231C1E] p-6 flex flex-col z-10 overflow-y-auto shadow-2xl"
            >
              <div className="mb-6 flex items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl font-black text-primary tracking-tighter uppercase">VITA-FEMME</h1>
                  <p className="text-[9px] font-black text-ink-muted uppercase tracking-widest mt-0.5">{t('byCreator')}</p>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={t('close')}
                  className="p-2 rounded-xl text-ink-muted hover:text-ink hover:bg-gray-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="mb-4">
                <LanguageSelector variant="full" />
              </div>
              <div className="flex-1 space-y-2">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3.5 px-5 py-3.5 rounded-[20px] transition-all cursor-pointer ${
                      activeTab === item.id
                        ? 'bg-primary text-white shadow-lg shadow-primary/20 font-black'
                        : 'text-ink-secondary hover:bg-gray-50 dark:hover:bg-white/5 font-bold'
                    } text-[11px] tracking-widest uppercase`}
                  >
                    <item.icon size={18} />
                    {item.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  void logout();
                }}
                className="mt-6 w-full flex items-center gap-3.5 px-5 py-3.5 rounded-[20px] text-red-500 bg-red-50 dark:bg-red-500/10 font-black text-[10px] tracking-widest uppercase cursor-pointer"
              >
                <LogOut size={17} />
                {t('logout')}
              </button>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-40 flex items-center justify-between gap-2 px-4 py-3 bg-white/95 dark:bg-[#231C1E]/95 backdrop-blur-xl border-b border-[#F0E6E4] dark:border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setMobileMenuOpen(true)}
            aria-label={t('openMenuLabel')}
            className="p-2 rounded-xl bg-primary-soft text-primary cursor-pointer shrink-0"
          >
            <Menu size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-black text-primary tracking-tighter uppercase leading-none">VITA-FEMME</h1>
            <p className="text-[8px] font-black text-ink-muted uppercase tracking-widest mt-0.5 truncate">{t('byCreator')}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <LanguageSelector variant="compact" />
          <button
            onClick={toggleDarkMode}
            aria-label={darkMode ? t('lightMode') : t('darkMode')}
            className="p-2 rounded-xl bg-gray-100 dark:bg-white/10 text-ink cursor-pointer"
          >
            {darkMode ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button
            onClick={logout}
            aria-label={t('logout')}
            className="p-2 rounded-xl bg-red-50 dark:bg-red-500/15 text-red-500 cursor-pointer"
          >
            <LogOut size={15} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl mx-auto w-full p-5 md:p-10 md:pt-12">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
          >
            {renderContent()}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-4 inset-x-3 bg-surface/95 backdrop-blur-xl border border-black/5 dark:border-white/10 px-1.5 py-2 flex justify-around items-center z-50 rounded-[28px] shadow-2xl overflow-x-auto">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center gap-1 px-2 py-2 rounded-2xl transition-all shrink-0 cursor-pointer ${
              activeTab === item.id ? 'text-primary' : 'text-ink-muted'
            }`}
          >
            <item.icon size={19} strokeWidth={activeTab === item.id ? 2.5 : 2} />
            <span className="text-[8px] font-black uppercase tracking-wider">{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
