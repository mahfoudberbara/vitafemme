export interface LanguageInfo {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  dir: 'ltr' | 'rtl';
  locale: string;
  defaultCurrency: string;
  searchAliases?: string;
}

export const LANGUAGES: LanguageInfo[] = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🌍', dir: 'ltr', locale: 'en-US', defaultCurrency: 'USD', searchAliases: 'anglais' },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷', dir: 'ltr', locale: 'fr-FR', defaultCurrency: 'EUR', searchAliases: 'francais français' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', flag: '🇪🇸', dir: 'ltr', locale: 'es-ES', defaultCurrency: 'EUR', searchAliases: 'espagnol' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦', dir: 'rtl', locale: 'ar-SA', defaultCurrency: 'SAR', searchAliases: 'arabe' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', flag: '🇧🇷', dir: 'ltr', locale: 'pt-BR', defaultCurrency: 'BRL', searchAliases: 'portugais' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', flag: '🇩🇪', dir: 'ltr', locale: 'de-DE', defaultCurrency: 'EUR', searchAliases: 'allemand' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', flag: '🇮🇹', dir: 'ltr', locale: 'it-IT', defaultCurrency: 'EUR', searchAliases: 'italien' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺', dir: 'ltr', locale: 'ru-RU', defaultCurrency: 'RUB', searchAliases: 'russe russie' },
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', flag: '🇺🇦', dir: 'ltr', locale: 'uk-UA', defaultCurrency: 'EUR', searchAliases: 'ukrainien ukraine' },
  { code: 'zh', name: 'Chinese (Simplified)', nativeName: '中文', flag: '🇨🇳', dir: 'ltr', locale: 'zh-CN', defaultCurrency: 'CNY', searchAliases: 'chinois mandarin' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', flag: '🇯🇵', dir: 'ltr', locale: 'ja-JP', defaultCurrency: 'JPY', searchAliases: 'japonais' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', flag: '🇰🇷', dir: 'ltr', locale: 'ko-KR', defaultCurrency: 'KRW', searchAliases: 'coreen coréen' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳', dir: 'ltr', locale: 'hi-IN', defaultCurrency: 'INR', searchAliases: 'indien hindi' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇧🇩', dir: 'ltr', locale: 'bn-BD', defaultCurrency: 'USD', searchAliases: 'bengali bangla' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: '🇹🇷', dir: 'ltr', locale: 'tr-TR', defaultCurrency: 'TRY', searchAliases: 'turc turquie' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', flag: '🇮🇩', dir: 'ltr', locale: 'id-ID', defaultCurrency: 'IDR', searchAliases: 'indonesien indonésien' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', flag: '🇻🇳', dir: 'ltr', locale: 'vi-VN', defaultCurrency: 'USD', searchAliases: 'vietnamien vietnam' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', flag: '🇹🇭', dir: 'ltr', locale: 'th-TH', defaultCurrency: 'USD', searchAliases: 'thai thaï thailandais' },
  { code: 'fa', name: 'Persian', nativeName: 'فارسی', flag: '🇮🇷', dir: 'rtl', locale: 'fa-IR', defaultCurrency: 'USD', searchAliases: 'persan farsi iran' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', flag: '🇵🇰', dir: 'rtl', locale: 'ur-PK', defaultCurrency: 'PKR', searchAliases: 'ourdou pakistan' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', flag: '🇳🇱', dir: 'ltr', locale: 'nl-NL', defaultCurrency: 'EUR', searchAliases: 'neerlandais néerlandais hollandais' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', flag: '🇵🇱', dir: 'ltr', locale: 'pl-PL', defaultCurrency: 'PLN', searchAliases: 'polonais pologne' },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', flag: '🇷🇴', dir: 'ltr', locale: 'ro-RO', defaultCurrency: 'EUR', searchAliases: 'roumain roumanie' },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', flag: '🇬🇷', dir: 'ltr', locale: 'el-GR', defaultCurrency: 'EUR', searchAliases: 'grec grece' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', flag: '🇸🇪', dir: 'ltr', locale: 'sv-SE', defaultCurrency: 'EUR', searchAliases: 'suedois suédois suede' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', flag: '🇰🇪', dir: 'ltr', locale: 'sw-KE', defaultCurrency: 'KES', searchAliases: 'swahili' },
];

export const CURRENCIES: { code: string; symbol: string; label: string }[] = [
  { code: 'USD', symbol: '$', label: 'USD ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP (£)' },
  { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$)' },
  { code: 'AUD', symbol: 'A$', label: 'AUD (A$)' },
  { code: 'CHF', symbol: 'CHF', label: 'CHF' },
  { code: 'SAR', symbol: 'SAR', label: 'SAR' },
  { code: 'AED', symbol: 'AED', label: 'AED' },
  { code: 'DZD', symbol: 'DZD', label: 'DZD' },
  { code: 'MAD', symbol: 'MAD', label: 'MAD' },
  { code: 'TND', symbol: 'TND', label: 'TND' },
  { code: 'EGP', symbol: 'EGP', label: 'EGP' },
  { code: 'BRL', symbol: 'R$', label: 'BRL (R$)' },
  { code: 'MXN', symbol: 'MX$', label: 'MXN (MX$)' },
  { code: 'JPY', symbol: '¥', label: 'JPY (¥)' },
  { code: 'CNY', symbol: '¥', label: 'CNY (¥)' },
  { code: 'KRW', symbol: '₩', label: 'KRW (₩)' },
  { code: 'INR', symbol: '₹', label: 'INR (₹)' },
  { code: 'PKR', symbol: 'Rs', label: 'PKR (Rs)' },
  { code: 'TRY', symbol: '₺', label: 'TRY (₺)' },
  { code: 'IDR', symbol: 'Rp', label: 'IDR (Rp)' },
  { code: 'PLN', symbol: 'zł', label: 'PLN (zł)' },
  { code: 'RUB', symbol: '₽', label: 'RUB (₽)' },
  { code: 'KES', symbol: 'KSh', label: 'KES (KSh)' },
  { code: 'NGN', symbol: '₦', label: 'NGN (₦)' },
  { code: 'ZAR', symbol: 'R', label: 'ZAR (R)' },
];

export function getLanguageInfo(code: string): LanguageInfo {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}
