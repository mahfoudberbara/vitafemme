import { useState, useEffect, useMemo } from 'react';
import { collection, query, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { BarChart3, Users, Eye, Calendar } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { db } from '../services/firebase';
import { useApp } from '../contexts/AppContext';
import type { SiteVisitorRecord, DailyVisitStatRecord } from '../services/analytics';

export default function AdminAnalytics() {
  const { t, languageInfo } = useApp();
  const [stats, setStats] = useState<DailyVisitStatRecord[]>([]);
  const [visitors, setVisitors] = useState<SiteVisitorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let statsReady = false;
    let visitorsReady = false;
    const finishIfReady = () => {
      if (statsReady && visitorsReady) setLoading(false);
    };

    const statsQuery = query(
      collection(db, 'site_stats'),
      orderBy('date', 'desc'),
      limit(30)
    );
    const visitorsQuery = query(
      collection(db, 'site_visitors'),
      orderBy('lastVisitAt', 'desc'),
      limit(50)
    );

    const unsubStats = onSnapshot(
      statsQuery,
      (snap) => {
        setStats(snap.docs.map((d) => d.data() as DailyVisitStatRecord));
        statsReady = true;
        finishIfReady();
      },
      () => {
        setErrorMsg(t('analyticsError'));
        statsReady = true;
        finishIfReady();
      }
    );

    const unsubVisitors = onSnapshot(
      visitorsQuery,
      (snap) => {
        setVisitors(snap.docs.map((d) => d.data() as SiteVisitorRecord));
        visitorsReady = true;
        finishIfReady();
      },
      () => {
        setErrorMsg(t('analyticsError'));
        visitorsReady = true;
        finishIfReady();
      }
    );

    return () => {
      unsubStats();
      unsubVisitors();
    };
  }, [t]);

  const todayStr = new Date().toISOString().split('T')[0];

  const { totalVisits, todayVisits, chartData } = useMemo(() => {
    let total = 0;
    let today = 0;
    for (const s of stats) {
      total += s.visits || 0;
      if (s.date === todayStr) today = s.visits || 0;
    }
    const last14 = [...stats]
      .slice(0, 14)
      .reverse()
      .map((s) => ({
        label: new Date(`${s.date}T00:00:00`).toLocaleDateString(languageInfo.locale, {
          day: 'numeric',
          month: 'short',
        }),
        visits: s.visits || 0,
        signedIn: s.signedInVisits || 0,
      }));
    return { totalVisits: total, todayVisits: today, chartData: last14 };
  }, [stats, todayStr, languageInfo.locale]);

  return (
    <section className="card-sleek !p-7 md:!p-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-primary font-semibold text-sm">
            <BarChart3 size={17} />
            <span>{t('analyticsTitle')}</span>
          </div>
          <p className="text-sm text-ink-secondary mt-1">{t('analyticsSub')}</p>
        </div>
        <span className="text-xs font-medium text-ink-muted">{t('analyticsOwnerOnly')}</span>
      </div>

      {errorMsg && (
        <p className="text-sm font-medium text-red-600 dark:text-red-400">{errorMsg}</p>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Eye size={14} className="text-primary" />
            <span>{t('analyticsTotalVisits')}</span>
          </div>
          <p className="text-3xl font-bold text-ink tabular-nums">
            {loading ? '—' : totalVisits.toLocaleString(languageInfo.locale)}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Calendar size={14} className="text-secondary" />
            <span>{t('analyticsTodayVisits')}</span>
          </div>
          <p className="text-3xl font-bold text-ink tabular-nums">
            {loading ? '—' : todayVisits.toLocaleString(languageInfo.locale)}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink-muted">
            <Users size={14} className="text-emerald-600 dark:text-emerald-400" />
            <span>{t('analyticsSignedInVisitors')}</span>
          </div>
          <p className="text-3xl font-bold text-ink tabular-nums">
            {loading ? '—' : visitors.length.toLocaleString(languageInfo.locale)}
          </p>
        </div>
      </div>

      {/* 14-day Trend Chart */}
      {chartData.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-ink">{t('analyticsChartTitle')}</h4>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#998B8D' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#998B8D' }} />
                <Tooltip />
                <Bar dataKey="visits" name={t('analyticsTotalVisits')} fill="#FF7E67" radius={[8, 8, 0, 0]} />
                <Bar dataKey="signedIn" name={t('analyticsSignedInVisits')} fill="#5AAFE6" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Visitor List */}
      <div className="space-y-3 pt-2 border-t border-black/5 dark:border-white/10">
        <h4 className="text-sm font-semibold text-ink">{t('analyticsVisitorsListTitle')}</h4>

        {loading ? (
          <p className="text-sm text-ink-muted py-4">{t('loading')}</p>
        ) : visitors.length === 0 ? (
          <p className="text-sm text-ink-muted py-4">{t('analyticsNoVisitors')}</p>
        ) : (
          <div className="divide-y divide-black/5 dark:divide-white/10">
            {visitors.map((v) => {
              const name = v.displayName || v.email.split('@')[0];
              const initials = name.slice(0, 2).toUpperCase();
              const lastDate = new Date(v.lastVisitAt).toLocaleString(languageInfo.locale, {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div key={v.uid} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {v.photoURL ? (
                      <img
                        src={v.photoURL}
                        alt={name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover shrink-0 bg-primary-soft"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-primary-soft text-primary font-bold text-xs flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{name}</p>
                      <p className="text-xs text-ink-muted truncate">
                        {v.email}
                        {v.host ? ` · ${v.host}` : ''}
                        {v.language ? ` · ${v.language.toUpperCase()}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-end shrink-0 tabular-nums">
                    <p className="text-sm font-bold text-ink">
                      {t('analyticsVisitsCount', { count: v.visits })}
                    </p>
                    <p className="text-[11px] text-ink-muted">{lastDate}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-xs text-ink-muted leading-relaxed">{t('analyticsPrivacyNote')}</p>
    </section>
  );
}
