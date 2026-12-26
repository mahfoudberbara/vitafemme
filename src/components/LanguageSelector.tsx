import { useState } from 'react';
import { Globe, Search, Check, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { LANGUAGES } from '../i18n/languages';
import { useApp } from '../contexts/AppContext';

interface Props {
  variant?: 'pill' | 'compact' | 'full';
}

export default function LanguageSelector({ variant = 'pill' }: Props) {
  const { language, languageInfo, setLanguage, t } = useApp();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const filtered = LANGUAGES.filter((l) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      l.name.toLowerCase().includes(q) ||
      l.nativeName.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q) ||
      (l.searchAliases?.toLowerCase().includes(q) ?? false)
    );
  });

  return (
    <>
      {variant === 'compact' ? (
        <button
          onClick={() => setOpen(true)}
          aria-label={t('chooseLanguage')}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary-soft text-primary hover:opacity-90 transition-all text-xs font-black uppercase cursor-pointer"
        >
          <Globe size={15} />
          <span>{languageInfo.code.toUpperCase()}</span>
        </button>
      ) : variant === 'full' ? (
        <button
          onClick={() => setOpen(true)}
          className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-gray-50 dark:bg-[#2F2527] hover:bg-gray-100 dark:hover:bg-[#3A2E30] transition-all text-sm font-bold text-gray-800 dark:text-gray-100 cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <span className="text-lg">{languageInfo.flag}</span>
            <span>{languageInfo.nativeName}</span>
            <span className="text-xs text-gray-400 font-medium">({languageInfo.name})</span>
          </span>
          <Globe size={18} className="text-primary" />
        </button>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/90 dark:bg-[#261E20] border border-[#F0E6E4] dark:border-[#3A2E30] shadow-sleek text-gray-700 dark:text-gray-200 hover:border-primary/40 transition-all text-xs font-bold cursor-pointer"
        >
          <Globe size={15} className="text-primary" />
          <span>{languageInfo.flag}</span>
          <span>{languageInfo.nativeName}</span>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/45 backdrop-blur-md"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-[#261E20] w-full max-w-md rounded-[32px] p-6 shadow-2xl border border-[#F0E6E4] dark:border-[#3A2E30] max-h-[85vh] flex flex-col"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="sleek-title">
                  <span className="sleek-dot"></span> {t('chooseLanguage')}
                </div>
                <button
                  onClick={() => setOpen(false)}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#3A2E30] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="relative mb-4">
                <Search size={16} className="absolute start-4 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('searchLanguage')}
                  className="w-full ps-11 pe-4 py-3 rounded-2xl bg-gray-50 dark:bg-[#1E1719] text-sm font-semibold text-gray-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="overflow-y-auto space-y-1.5 pe-1 flex-1">
                {filtered.map((item) => {
                  const isActive = item.code === language;
                  return (
                    <button
                      key={item.code}
                      onClick={() => {
                        setLanguage(item.code);
                        setOpen(false);
                        setSearch('');
                      }}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl transition-all text-start cursor-pointer ${
                        isActive
                          ? 'bg-primary-soft dark:bg-primary/20 text-primary font-bold'
                          : 'hover:bg-gray-50 dark:hover:bg-[#2F2527] text-gray-700 dark:text-gray-200 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <span className="text-xl">{item.flag}</span>
                        <span>
                          <span className="block text-sm font-bold leading-tight">{item.nativeName}</span>
                          <span className="block text-[10px] text-gray-400 uppercase tracking-wider">
                            {item.name} • {item.dir.toUpperCase()}
                          </span>
                        </span>
                      </span>
                      {isActive && <Check size={18} className="text-primary" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
