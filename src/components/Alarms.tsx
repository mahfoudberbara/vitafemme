import { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, addDoc, deleteDoc, doc, updateDoc, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { Alarm, AlarmSoundId } from '../types';
import { useApp } from '../contexts/AppContext';
import { playAlarmSound } from '../utils/sounds';
import { motion, AnimatePresence } from 'motion/react';
import { Plus, Trash2, Bell, Volume2, Droplets } from 'lucide-react';

interface Props {
  user: User;
}

export default function Alarms({ user }: Props) {
  const { t, notificationsEnabled, requestNotificationPermission, hydrationReminder, setHydrationReminder } = useApp();
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newTime, setNewTime] = useState('07:15');
  const [newLabel, setNewLabel] = useState('');
  const [newDays, setNewDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [newSound, setNewSound] = useState<AlarmSoundId>('chime');

  const dayLabels = [t('daySun'), t('dayMon'), t('dayTue'), t('dayWed'), t('dayThu'), t('dayFri'), t('daySat')];
  const sounds: { id: AlarmSoundId; label: string }[] = [
    { id: 'chime', label: t('soundChime') },
    { id: 'bell', label: t('soundBell') },
    { id: 'zen', label: t('soundZen') },
    { id: 'pulse', label: t('soundPulse') },
  ];

  useEffect(() => {
    const q = query(collection(db, 'alarms'), where('userId', '==', user.uid), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Alarm));
        setAlarms(data.sort((a, b) => a.time.localeCompare(b.time)));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'alarms')
    );
    return unsubscribe;
  }, [user.uid]);

  const toggleNewDay = (dayIdx: number) => {
    setNewDays((prev) => (prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort()));
  };

  const addAlarm = async () => {
    try {
      await addDoc(collection(db, 'alarms'), {
        userId: user.uid,
        time: newTime,
        label: (newLabel.trim() || t('routineDefaultLabel')).slice(0, 120),
        isActive: true,
        days: newDays,
        sound: newSound,
      });
      setShowAdd(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'alarms');
    }
  };

  const deleteAlarm = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'alarms', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `alarms/${id}`);
    }
  };

  const toggleAlarm = async (alarm: Alarm) => {
    if (!alarm.id) return;
    try {
      await updateDoc(doc(db, 'alarms', alarm.id), { isActive: !alarm.isActive });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `alarms/${alarm.id}`);
    }
  };

  const toggleAlarmDay = async (alarm: Alarm, dayIdx: number) => {
    if (!alarm.id) return;
    const current = Array.isArray(alarm.days) ? alarm.days : [];
    const nextDays = current.includes(dayIdx) ? current.filter((d) => d !== dayIdx) : [...current, dayIdx].sort();
    try {
      await updateDoc(doc(db, 'alarms', alarm.id), { days: nextDays });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `alarms/${alarm.id}`);
    }
  };

  const notifBlocked = typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'denied';

  return (
    <div className="space-y-8 pb-16">
      <header className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-ink">{t('alarmsTitle')}</h2>
          <p className="text-ink-secondary mt-2 font-medium">{t('alarmsSub')}</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="bg-primary text-white py-3.5 px-7 rounded-2xl shadow-lg shadow-primary/20 font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
        >
          <Plus size={18} /> {t('newAlarm')}
        </button>
      </header>

      {/* Push Notifications & Hydration Reminder */}
      <div className="card-sleek flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="p-3.5 rounded-2xl bg-primary-soft text-primary">
            <Bell size={22} />
          </div>
          <div>
            <p className="font-bold text-ink">{t('notificationsTitle')}</p>
            <p className="text-xs text-ink-secondary mt-0.5">{t('notificationsSub')}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => setHydrationReminder(!hydrationReminder)}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              hydrationReminder ? 'bg-secondary text-white' : 'bg-gray-100 dark:bg-white/10 text-ink-secondary'
            }`}
          >
            <Droplets size={14} /> {t('hydrationReminder')}
          </button>
          <button
            onClick={requestNotificationPermission}
            disabled={notificationsEnabled || notifBlocked}
            className={`px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer ${
              notificationsEnabled
                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600'
                : notifBlocked
                  ? 'bg-gray-100 dark:bg-white/10 text-ink-muted'
                  : 'bg-primary text-white'
            }`}
          >
            {notificationsEnabled
              ? t('notificationsActive')
              : notifBlocked
                ? t('notificationsBlocked')
                : t('enableNotifications')}
          </button>
        </div>
      </div>

      {/* Alarms Grid */}
      {alarms.length === 0 ? (
        <div className="card-sleek py-14 text-center text-ink-muted text-sm font-semibold">{t('noAlarms')}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence>
            {alarms.map((alarm) => (
              <motion.div
                key={alarm.id}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className={`card-sleek relative group flex flex-col min-h-[260px] ${!alarm.isActive ? 'opacity-65' : ''}`}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="sleek-title">
                    <span className="sleek-dot"></span> {t(`sound${(alarm.sound || 'chime').charAt(0).toUpperCase() + (alarm.sound || 'chime').slice(1)}`)}
                  </div>
                  <button
                    onClick={() => playAlarmSound(alarm.sound || 'chime')}
                    className="p-2 rounded-xl bg-gray-50 dark:bg-white/5 text-primary hover:bg-primary-soft cursor-pointer"
                    aria-label={t('previewSound')}
                  >
                    <Volume2 size={14} />
                  </button>
                </div>

                <div className="mb-4">
                  <p className="text-5xl font-light tracking-tighter text-ink tabular-nums">{alarm.time}</p>
                  <p className="text-xs text-ink-secondary font-bold uppercase tracking-wider mt-1">{alarm.label}</p>
                </div>

                <div className="flex gap-1.5 mb-5">
                  {dayLabels.map((day, i) => {
                    const active = (alarm.days || []).includes(i);
                    return (
                      <button
                        key={i}
                        onClick={() => toggleAlarmDay(alarm, i)}
                        className={`text-[10px] w-7 h-7 flex items-center justify-center rounded-full font-black cursor-pointer transition-all ${
                          active ? 'bg-primary text-white' : 'bg-gray-100 dark:bg-white/10 text-ink-muted hover:bg-primary-soft'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-auto flex justify-between items-center">
                  <button
                    onClick={() => toggleAlarm(alarm)}
                    className={`w-12 h-7 rounded-full relative cursor-pointer transition-colors duration-300 ${alarm.isActive ? 'bg-primary' : 'bg-gray-300 dark:bg-white/20'}`}
                    aria-label={t('toggleAlarmLabel')}
                  >
                    <motion.div
                      animate={{ x: alarm.isActive ? 22 : 3 }}
                      className="w-5 h-5 bg-white rounded-full absolute top-1 start-0 shadow-sm"
                    />
                  </button>
                  <button onClick={() => alarm.id && deleteAlarm(alarm.id)} className="text-ink-muted hover:text-red-500 p-2 cursor-pointer">
                    <Trash2 size={17} />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-surface p-7 rounded-[32px] w-full max-w-sm shadow-2xl space-y-5">
            <div className="sleek-title"><span className="sleek-dot"></span> {t('newAlarm')}</div>
            <div>
              <label className="block text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2">{t('timeSetting')}</label>
              <input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className="w-full text-4xl p-4 bg-gray-50 dark:bg-white/5 text-ink rounded-2xl font-light tracking-tighter" />
            </div>
            <div>
              <label className="block text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2">{t('routineLabel')}</label>
              <input type="text" maxLength={120} placeholder={t('routinePlaceholder')} value={newLabel} onChange={(e) => setNewLabel(e.target.value)} className="w-full p-3.5 bg-gray-50 dark:bg-white/5 text-ink rounded-2xl font-bold text-sm" />
            </div>
            <div>
              <label className="block text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2">{t('repeatDays')}</label>
              <div className="flex justify-between gap-1">
                {dayLabels.map((d, i) => (
                  <button
                    key={i}
                    onClick={() => toggleNewDay(i)}
                    className={`w-9 h-9 rounded-full text-xs font-black cursor-pointer ${newDays.includes(i) ? 'bg-primary text-white' : 'bg-gray-100 dark:bg-white/10 text-ink-muted'}`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[10px] font-black text-ink-muted uppercase tracking-widest mb-2">{t('alarmSound')}</label>
              <div className="grid grid-cols-2 gap-2">
                {sounds.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setNewSound(s.id);
                      playAlarmSound(s.id);
                    }}
                    className={`px-3 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      newSound === s.id ? 'bg-primary-soft text-primary ring-2 ring-primary' : 'bg-gray-50 dark:bg-white/5 text-ink-secondary'
                    }`}
                  >
                    <Volume2 size={12} /> {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowAdd(false)} className="flex-1 py-3.5 text-ink-muted font-black uppercase text-xs cursor-pointer">{t('cancel')}</button>
              <button onClick={addAlarm} className="flex-1 py-3.5 bg-primary text-white rounded-2xl font-black uppercase text-xs cursor-pointer">{t('save')}</button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
