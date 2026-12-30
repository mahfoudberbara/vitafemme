import { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  orderBy,
  setDoc,
  updateDoc,
  limit,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import { BudgetEntry, SavingsGoal, BudgetLimit } from '../types';
import { useApp } from '../contexts/AppContext';
import { generateFinanceAdviceAI } from '../services/ai';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Trash2,
  ArrowUpRight,
  ArrowDownLeft,
  PieChart as PieChartIcon,
  Download,
  Sparkles,
  Loader2,
  Target,
  AlertTriangle,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';

interface Props {
  user: User;
}

const COLORS = ['#FF7E67', '#5AAFE6', '#34D399', '#FBBF24', '#A78BFA', '#FB7185', '#60A5FA', '#94A3B8'];
const GOAL_EMOJIS = ['✈️', '🏠', '💎', '🎓', '🛍️', '🌿', '🚗', '💰'];

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export default function Budget({ user }: Props) {
  const { t, formatMoney, currency, languageInfo } = useApp();

  const [entries, setEntries] = useState<BudgetEntry[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [limits, setLimits] = useState<BudgetLimit[]>([]);

  // Transaction modal
  const [showAdd, setShowAdd] = useState(false);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Groceries');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [desc, setDesc] = useState('');

  // Savings goal modal
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalEmoji, setGoalEmoji] = useState('✈️');

  // Limit modal
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [limitCategory, setLimitCategory] = useState('Groceries');
  const [limitAmount, setLimitAmount] = useState('');

  // AI Finance Advisor
  const [aiAdvice, setAiAdvice] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const categoryOptions = [
    { id: 'Groceries', label: t('catGroceries') },
    { id: 'Shopping', label: t('catShopping') },
    { id: 'Health', label: t('catHealth') },
    { id: 'Sport', label: t('catSport') },
    { id: 'Leisure', label: t('catLeisure') },
    { id: 'Housing', label: t('catRent') },
    { id: 'Salary', label: t('catSalary') },
    { id: 'Other', label: t('catOther') },
  ];

  const translateCategory = (cat: string) =>
    categoryOptions.find((c) => c.id.toLowerCase() === cat.toLowerCase())?.label || cat;

  useEffect(() => {
    const q = query(collection(db, 'budgets'), where('userId', '==', user.uid), orderBy('date', 'desc'), limit(200));
    const gQ = query(collection(db, 'savings_goals'), where('userId', '==', user.uid), limit(25));
    const lQ = query(collection(db, 'budget_limits'), where('userId', '==', user.uid), limit(25));

    const unsubB = onSnapshot(
      q,
      (snap) => setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() } as BudgetEntry))),
      (error) => handleFirestoreError(error, OperationType.LIST, 'budgets')
    );
    const unsubG = onSnapshot(
      gQ,
      (snap) => setGoals(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SavingsGoal))),
      (error) => handleFirestoreError(error, OperationType.LIST, 'savings_goals')
    );
    const unsubL = onSnapshot(
      lQ,
      (snap) => setLimits(snap.docs.map((d) => ({ id: d.id, ...d.data() } as BudgetLimit))),
      (error) => handleFirestoreError(error, OperationType.LIST, 'budget_limits')
    );

    return () => {
      unsubB();
      unsubG();
      unsubL();
    };
  }, [user.uid]);

  const totalIncome = entries.filter((e) => e.type === 'income').reduce((a, c) => a + c.amount, 0);
  const totalExpense = entries.filter((e) => e.type === 'expense').reduce((a, c) => a + c.amount, 0);
  const balance = totalIncome - totalExpense;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const monthlyExpenseByCategory = entries
    .filter((e) => e.type === 'expense' && e.date >= monthStart)
    .reduce((acc, curr) => {
      acc[curr.category] = (acc[curr.category] || 0) + curr.amount;
      return acc;
    }, {} as Record<string, number>);

  const expenseData = entries
    .filter((e) => e.type === 'expense')
    .reduce((acc, curr) => {
      const label = translateCategory(curr.category);
      const existing = acc.find((item) => item.name === label);
      if (existing) existing.value += curr.amount;
      else acc.push({ name: label, value: curr.amount });
      return acc;
    }, [] as { name: string; value: number }[]);

  const addEntry = async () => {
    const num = parseFloat(amount);
    if (!num || num <= 0) return;
    try {
      await addDoc(collection(db, 'budgets'), {
        userId: user.uid,
        amount: num,
        category: category.slice(0, 60),
        type,
        description: (desc.trim() || category).slice(0, 200),
        date: Date.now(),
      });
      setAmount('');
      setDesc('');
      setShowAdd(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'budgets');
    }
  };

  const deleteEntry = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'budgets', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `budgets/${id}`);
    }
  };

  const createGoal = async () => {
    const target = parseFloat(goalTarget);
    if (!goalTitle.trim() || !target || target <= 0) return;
    try {
      await addDoc(collection(db, 'savings_goals'), {
        userId: user.uid,
        title: goalTitle.trim().slice(0, 100),
        targetAmount: target,
        currentAmount: 0,
        emoji: goalEmoji,
        createdAt: Date.now(),
      });
      setGoalTitle('');
      setGoalTarget('');
      setShowGoalModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'savings_goals');
    }
  };

  const depositToGoal = async (goal: SavingsGoal, deposit: number) => {
    if (!goal.id || deposit <= 0) return;
    try {
      await updateDoc(doc(db, 'savings_goals', goal.id), {
        currentAmount: Math.min(100000000, goal.currentAmount + deposit),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `savings_goals/${goal.id}`);
    }
  };

  const deleteGoal = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'savings_goals', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `savings_goals/${id}`);
    }
  };

  const saveLimit = async () => {
    const num = parseFloat(limitAmount);
    if (!num || num <= 0) return;
    const slug = limitCategory.replace(/[^a-zA-Z0-9_-]/g, '_');
    const docId = `${user.uid}_${slug}`;
    try {
      await setDoc(doc(db, 'budget_limits', docId), {
        userId: user.uid,
        category: limitCategory,
        monthlyLimit: num,
      });
      setLimitAmount('');
      setShowLimitModal(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `budget_limits/${docId}`);
    }
  };

  const deleteLimit = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'budget_limits', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `budget_limits/${id}`);
    }
  };

  const handleExportCSV = () => {
    const header = [t('csvDate'), t('csvType'), t('category'), t('description'), `${t('amount')} (${currency})`];
    const rows = entries.map((e) => [
      new Date(e.date).toISOString().split('T')[0],
      e.type === 'income' ? t('income') : t('expense'),
      translateCategory(e.category),
      e.description === e.category ? translateCategory(e.category) : e.description,
      e.amount,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vita-femme-budget.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const fetchFinanceAdvice = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const text = await generateFinanceAdviceAI({
        totalIncome,
        totalExpense,
        categories: expenseData,
        currency,
        language: languageInfo.name,
      });
      setAiAdvice(text);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : t('errBudgetAnalyze'));
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <header className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h2 className="text-3xl md:text-4xl font-bold tracking-tight text-ink">{t('budgetTitle')}</h2>
          <p className="text-ink-secondary mt-2 font-medium">{t('budgetSub')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportCSV}
            disabled={entries.length === 0}
            className="bg-surface text-ink py-3.5 px-5 rounded-2xl shadow-sleek font-bold text-xs uppercase tracking-wider flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Download size={16} /> {t('exportCSV')}
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="bg-primary text-white py-3.5 px-6 rounded-2xl shadow-lg shadow-primary/20 font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
          >
            <Plus size={18} /> {t('addTransaction')}
          </button>
        </div>
      </header>

      {/* Summary & Chart */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card-sleek flex flex-col justify-center">
          <div className="sleek-title mb-2">
            <span className="sleek-dot"></span> {t('currentBalance')}
          </div>
          <p className={`text-4xl md:text-5xl font-black tracking-tighter ${balance >= 0 ? 'text-ink' : 'text-red-500'}`}>
            {formatMoney(balance)}
          </p>
          <div className="flex gap-4 mt-6">
            <div className="flex-1 p-4 bg-emerald-50 dark:bg-emerald-500/15 rounded-2xl">
              <p className="text-[10px] font-black text-emerald-600 uppercase tracking-widest mb-1">{t('income')}</p>
              <p className="text-lg font-black text-emerald-700 dark:text-emerald-400">+{formatMoney(totalIncome)}</p>
            </div>
            <div className="flex-1 p-4 bg-primary-soft rounded-2xl">
              <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-1">{t('expenses')}</p>
              <p className="text-lg font-black text-primary">-{formatMoney(totalExpense)}</p>
            </div>
          </div>
        </div>

        <div className="card-sleek h-[300px] flex flex-col">
          <div className="sleek-title mb-2 text-primary">
            <span className="sleek-dot"></span> {t('expenseBreakdown')}
          </div>
          <div className="flex-1">
            {expenseData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={expenseData} cx="50%" cy="50%" innerRadius={55} outerRadius={78} paddingAngle={5} dataKey="value">
                    {expenseData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatMoney(Number(val))} />
                  <Legend wrapperStyle={{ fontSize: '10px', fontWeight: 'bold' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-ink-muted font-bold uppercase tracking-widest text-xs">
                {t('noExpenses')}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Savings Goals + Monthly Category Limits */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-sleek space-y-5">
          <div className="flex items-center justify-between">
            <div className="sleek-title"><span className="sleek-dot"></span> <Target size={14} /> {t('savingsGoals')}</div>
            <button onClick={() => setShowGoalModal(true)} className="px-3.5 py-2 rounded-xl bg-primary-soft text-primary text-[10px] font-black uppercase tracking-wider cursor-pointer">
              + {t('newGoal')}
            </button>
          </div>
          {goals.length > 0 ? (
            <div className="space-y-4">
              {goals.map((g) => {
                const pct = Math.min(100, Math.round((g.currentAmount / Math.max(1, g.targetAmount)) * 100));
                return (
                  <div key={g.id} className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-ink flex items-center gap-2">
                        <span>{g.emoji || '💰'}</span> {g.title}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => depositToGoal(g, Math.max(10, Math.round(g.targetAmount * 0.1)))}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[10px] font-black uppercase cursor-pointer"
                        >
                          +{formatMoney(Math.max(10, Math.round(g.targetAmount * 0.1)))}
                        </button>
                        <button onClick={() => g.id && deleteGoal(g.id)} className="text-ink-muted hover:text-red-500 cursor-pointer">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="h-2.5 bg-gray-200 dark:bg-white/10 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="text-[11px] font-bold text-ink-secondary">
                      {formatMoney(g.currentAmount)} / {formatMoney(g.targetAmount)} ({pct}%)
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-ink-muted font-semibold italic">{t('noGoals')}</p>
          )}
        </div>

        <div className="card-sleek space-y-5">
          <div className="flex items-center justify-between">
            <div className="sleek-title"><span className="sleek-dot !bg-secondary"></span> {t('categoryLimits')}</div>
            <button onClick={() => setShowLimitModal(true)} className="px-3.5 py-2 rounded-xl bg-secondary-soft text-secondary text-[10px] font-black uppercase tracking-wider cursor-pointer">
              + {t('setLimit')}
            </button>
          </div>
          {limits.length > 0 ? (
            <div className="space-y-4">
              {limits.map((lim) => {
                const spent = monthlyExpenseByCategory[lim.category] || 0;
                const pct = Math.round((spent / Math.max(1, lim.monthlyLimit)) * 100);
                const over = spent > lim.monthlyLimit;
                const warn = !over && pct >= 80;
                return (
                  <div key={lim.id} className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-ink flex items-center gap-1.5">
                        {over && <AlertTriangle size={14} className="text-red-500" />}
                        {translateCategory(lim.category)}
                      </p>
                      <button onClick={() => lim.id && deleteLimit(lim.id)} className="text-ink-muted hover:text-red-500 cursor-pointer">
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="h-2.5 bg-gray-200 dark:bg-white/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${over ? 'bg-red-500' : warn ? 'bg-amber-500' : 'bg-secondary'}`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <p className={`text-[11px] font-bold ${over ? 'text-red-500' : 'text-ink-secondary'}`}>
                      {formatMoney(spent)} / {formatMoney(lim.monthlyLimit)} •{' '}
                      {over
                        ? `${formatMoney(spent - lim.monthlyLimit)} ${t('overLimit')}`
                        : `${formatMoney(lim.monthlyLimit - spent)} ${t('remaining')}`}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-ink-muted font-semibold italic">{t('noLimitsYet')}</p>
          )}
        </div>
      </div>

      {/* AI Finance Advisor */}
      <div className="bg-primary-soft p-8 rounded-[36px] border border-primary/10 space-y-4">
        <div className="sleek-title !text-primary"><span className="sleek-dot"></span> {t('aiFinanceTitle')}</div>
        <AnimatePresence mode="wait">
          {aiAdvice ? (
            <motion.p key="advice" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-ink font-bold text-lg leading-relaxed max-w-3xl">
              "{aiAdvice}"
            </motion.p>
          ) : (
            <p className="text-ink-secondary font-medium italic">{t('aiFinancePrompt')}</p>
          )}
        </AnimatePresence>
        {aiError && <p className="text-xs font-bold text-red-500">{aiError}</p>}
        <button
          disabled={aiLoading}
          onClick={fetchFinanceAdvice}
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-primary text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-primary/20 cursor-pointer disabled:opacity-60"
        >
          {aiLoading ? <><Loader2 size={16} className="animate-spin" /> {t('analyzing')}</> : <><Sparkles size={16} /> {t('analyzeFinanceBtn')}</>}
        </button>
      </div>

      {/* Transactions History */}
      <div className="card-sleek !p-0 overflow-hidden">
        <div className="p-6 border-b border-black/5 dark:border-white/10 flex items-center justify-between">
          <div className="sleek-title"><span className="sleek-dot"></span> {t('history')}</div>
          <PieChartIcon className="text-ink-muted" size={18} />
        </div>
        <div className="divide-y divide-black/5 dark:divide-white/5 max-h-[420px] overflow-y-auto px-3 pb-3">
          {entries.length === 0 && (
            <div className="p-12 text-center text-ink-muted font-bold uppercase tracking-widest text-xs">{t('noData')}</div>
          )}
          {entries.map((entry) => (
            <motion.div key={entry.id} layout className="p-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-white/5 rounded-2xl group">
              <div className="flex items-center gap-4">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${entry.type === 'income' ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600' : 'bg-primary-soft text-primary'}`}>
                  {entry.type === 'income' ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
                </div>
                <div>
                  <p className="font-bold text-ink">
                    {entry.description === entry.category ? translateCategory(entry.category) : entry.description}
                  </p>
                  <p className="text-[10px] text-ink-muted font-black uppercase tracking-widest mt-0.5">
                    {translateCategory(entry.category)} • {new Date(entry.date).toLocaleDateString(languageInfo.locale)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <p className={`text-base font-black ${entry.type === 'income' ? 'text-emerald-600' : 'text-ink'}`}>
                  {entry.type === 'income' ? '+' : '-'}{formatMoney(entry.amount)}
                </p>
                <button onClick={() => entry.id && deleteEntry(entry.id)} className="text-ink-muted hover:text-red-500 p-1.5 cursor-pointer">
                  <Trash2 size={16} />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Add Transaction Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-surface p-7 rounded-[32px] w-full max-w-sm shadow-2xl space-y-5">
            <div className="sleek-title"><span className="sleek-dot"></span> {t('addTransaction')}</div>
            <div className="flex p-1 bg-gray-100 dark:bg-white/10 rounded-2xl">
              <button onClick={() => setType('expense')} className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase cursor-pointer ${type === 'expense' ? 'bg-surface text-primary shadow-sm' : 'text-ink-muted'}`}>{t('expense')}</button>
              <button onClick={() => setType('income')} className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase cursor-pointer ${type === 'income' ? 'bg-surface text-emerald-600 shadow-sm' : 'text-ink-muted'}`}>{t('income')}</button>
            </div>
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="w-full text-4xl p-5 bg-gray-50 dark:bg-white/5 text-ink rounded-3xl font-black focus:outline-none focus:ring-2 focus:ring-primary" />
            <select className="w-full p-3.5 bg-gray-50 dark:bg-white/5 text-ink rounded-2xl font-bold" value={category} onChange={(e) => setCategory(e.target.value)}>
              {categoryOptions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <input type="text" maxLength={200} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t('description')} className="w-full p-3.5 bg-gray-50 dark:bg-white/5 text-ink rounded-2xl font-semibold text-sm" />
            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowAdd(false)} className="flex-1 py-3.5 text-ink-muted font-black uppercase text-xs cursor-pointer">{t('cancel')}</button>
              <button onClick={addEntry} className="flex-1 py-3.5 bg-primary text-white rounded-2xl font-black uppercase text-xs cursor-pointer">{t('confirm')}</button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Savings Goal Modal */}
      {showGoalModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-surface p-7 rounded-[32px] w-full max-w-sm shadow-2xl space-y-4">
            <div className="sleek-title"><span className="sleek-dot"></span> {t('newGoal')}</div>
            <div className="flex flex-wrap gap-2">
              {GOAL_EMOJIS.map((em) => (
                <button key={em} onClick={() => setGoalEmoji(em)} className={`w-10 h-10 rounded-xl text-xl cursor-pointer ${goalEmoji === em ? 'bg-primary-soft ring-2 ring-primary' : 'bg-gray-50 dark:bg-white/5'}`}>{em}</button>
              ))}
            </div>
            <input type="text" maxLength={100} value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder={t('goalName')} className="w-full p-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold" />
            <input type="number" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} placeholder={`${t('targetAmount')} (${currency})`} className="w-full p-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold" />
            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowGoalModal(false)} className="flex-1 py-3.5 text-ink-muted font-black uppercase text-xs cursor-pointer">{t('cancel')}</button>
              <button onClick={createGoal} className="flex-1 py-3.5 bg-primary text-white rounded-2xl font-black uppercase text-xs cursor-pointer">{t('save')}</button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Limit Modal */}
      {showLimitModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-surface p-7 rounded-[32px] w-full max-w-sm shadow-2xl space-y-4">
            <div className="sleek-title"><span className="sleek-dot"></span> {t('setLimit')}</div>
            <select className="w-full p-3.5 bg-gray-50 dark:bg-white/5 text-ink rounded-2xl font-bold" value={limitCategory} onChange={(e) => setLimitCategory(e.target.value)}>
              {categoryOptions.filter((c) => c.id !== 'Salary').map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <input type="number" value={limitAmount} onChange={(e) => setLimitAmount(e.target.value)} placeholder={`${t('amount')} (${currency})`} className="w-full p-3.5 rounded-2xl bg-gray-50 dark:bg-white/5 text-ink font-bold" />
            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowLimitModal(false)} className="flex-1 py-3.5 text-ink-muted font-black uppercase text-xs cursor-pointer">{t('cancel')}</button>
              <button onClick={saveLimit} className="flex-1 py-3.5 bg-primary text-white rounded-2xl font-black uppercase text-xs cursor-pointer">{t('save')}</button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
