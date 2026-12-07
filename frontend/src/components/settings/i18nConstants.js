/**
 * i18n option lists for the Regional Settings section in AdminSettings.
 *
 * Currency codes follow ISO 4217.
 * Locale codes follow BCP-47.
 * Format examples show how 1234.56 is displayed in that locale.
 *
 * UI language is derived from locale (zh-* → Chinese). The Language select
 * writes a default locale for that language; Number & Date Format can still
 * pick a more specific BCP-47 tag.
 */

/** UI language choices shown in Regional Settings. */
export const languageOptions = [
  { value: "en", label: "English", labelZh: "英语", defaultLocale: "en-US" },
  { value: "zh-CN", label: "中文（简体）", labelZh: "中文（简体）", defaultLocale: "zh-CN" },
  { value: "zh-TW", label: "中文（繁體）", labelZh: "中文（繁體）", defaultLocale: "zh-TW" },
];

/** Map a stored BCP-47 locale to a Language select value. */
export function languageFromLocale(locale) {
  const lang = String(locale || "").toLowerCase();
  if (lang.startsWith("zh-tw") || lang.startsWith("zh-hk") || lang.startsWith("zh-hant")) {
    return "zh-TW";
  }
  if (lang.startsWith("zh")) {
    return "zh-CN";
  }
  return "en";
}

export function isChineseUiLocale(locale) {
  return String(locale || "").toLowerCase().startsWith("zh");
}

/** Prefer Chinese label when the company UI locale is Chinese. */
export function localizedOptionLabel(option, locale) {
  if (isChineseUiLocale(locale) && option.labelZh) return option.labelZh;
  return option.label;
}

export const currencyOptions = [
  { value: "USD", label: "USD \u2014 US Dollar ($)", labelZh: "USD — 美元 ($)" },
  { value: "CAD", label: "CAD \u2014 Canadian Dollar (CA$)", labelZh: "CAD — 加拿大元 (CA$)" },
  { value: "AUD", label: "AUD \u2014 Australian Dollar (A$)", labelZh: "AUD — 澳大利亚元 (A$)" },
  { value: "NZD", label: "NZD \u2014 New Zealand Dollar (NZ$)", labelZh: "NZD — 新西兰元 (NZ$)" },
  { value: "GBP", label: "GBP \u2014 British Pound (\u00a3)", labelZh: "GBP — 英镑 (£)" },
  { value: "EUR", label: "EUR \u2014 Euro (\u20ac)", labelZh: "EUR — 欧元 (€)" },
  { value: "CHF", label: "CHF \u2014 Swiss Franc", labelZh: "CHF — 瑞士法郎" },
  { value: "SEK", label: "SEK \u2014 Swedish Krona", labelZh: "SEK — 瑞典克朗" },
  { value: "NOK", label: "NOK \u2014 Norwegian Krone", labelZh: "NOK — 挪威克朗" },
  { value: "DKK", label: "DKK \u2014 Danish Krone", labelZh: "DKK — 丹麦克朗" },
  { value: "BRL", label: "BRL \u2014 Brazilian Real (R$)", labelZh: "BRL — 巴西雷亚尔 (R$)" },
  { value: "MXN", label: "MXN \u2014 Mexican Peso (MX$)", labelZh: "MXN — 墨西哥比索 (MX$)" },
  { value: "INR", label: "INR \u2014 Indian Rupee (\u20b9)", labelZh: "INR — 印度卢比 (₹)" },
  { value: "NPR", label: "NPR \u2014 Nepalese Rupee (Rs)", labelZh: "NPR — 尼泊尔卢比 (Rs)" },
  { value: "JPY", label: "JPY \u2014 Japanese Yen (\u00a5)", labelZh: "JPY — 日元 (¥)" },
  { value: "CNY", label: "CNY \u2014 Chinese Yuan (\u00a5)", labelZh: "CNY — 人民币 (¥)" },
  { value: "KRW", label: "KRW \u2014 South Korean Won (\u20a9)", labelZh: "KRW — 韩元 (₩)" },
  { value: "SGD", label: "SGD \u2014 Singapore Dollar (S$)", labelZh: "SGD — 新加坡元 (S$)" },
  { value: "HKD", label: "HKD \u2014 Hong Kong Dollar (HK$)", labelZh: "HKD — 港元 (HK$)" },
  { value: "SAR", label: "SAR \u2014 Saudi Riyal (\ufdfc)", labelZh: "SAR — 沙特里亚尔" },
  { value: "AED", label: "AED \u2014 UAE Dirham", labelZh: "AED — 阿联酋迪拉姆" },
  { value: "ZAR", label: "ZAR \u2014 South African Rand (R)", labelZh: "ZAR — 南非兰特 (R)" },
];

export const localeOptions = [
  { value: "en-US", label: "English (US) \u2014 1,234.56", labelZh: "英语（美国）— 1,234.56" },
  { value: "en-GB", label: "English (UK) \u2014 1,234.56", labelZh: "英语（英国）— 1,234.56" },
  { value: "en-CA", label: "English (Canada) \u2014 1,234.56", labelZh: "英语（加拿大）— 1,234.56" },
  { value: "en-AU", label: "English (Australia) \u2014 1,234.56", labelZh: "英语（澳大利亚）— 1,234.56" },
  { value: "fr-FR", label: "Fran\u00e7ais (France) \u2014 1\u202f234,56", labelZh: "法语（法国）— 1 234,56" },
  { value: "fr-CA", label: "Fran\u00e7ais (Canada) \u2014 1\u202f234,56", labelZh: "法语（加拿大）— 1 234,56" },
  { value: "de-DE", label: "Deutsch \u2014 1.234,56", labelZh: "德语— 1.234,56" },
  { value: "es-ES", label: "Espa\u00f1ol (Espa\u00f1a) \u2014 1.234,56", labelZh: "西班牙语（西班牙）— 1.234,56" },
  { value: "es-MX", label: "Espa\u00f1ol (M\u00e9xico) \u2014 1,234.56", labelZh: "西班牙语（墨西哥）— 1,234.56" },
  { value: "pt-BR", label: "Portugu\u00eas (Brasil) \u2014 1.234,56", labelZh: "葡萄牙语（巴西）— 1.234,56" },
  { value: "pt-PT", label: "Portugu\u00eas (Portugal) \u2014 1.234,56", labelZh: "葡萄牙语（葡萄牙）— 1.234,56" },
  { value: "nl-NL", label: "Nederlands \u2014 1.234,56", labelZh: "荷兰语— 1.234,56" },
  { value: "it-IT", label: "Italiano \u2014 1.234,56", labelZh: "意大利语— 1.234,56" },
  { value: "pl-PL", label: "Polski \u2014 1\u00a0234,56", labelZh: "波兰语— 1 234,56" },
  { value: "ar-SA", label: "\u0639\u0631\u0628\u064a (Saudi Arabia) \u2014 1,234.56", labelZh: "阿拉伯语（沙特）— 1,234.56" },
  { value: "ja-JP", label: "\u65e5\u672c\u8a9e \u2014 1,234.56", labelZh: "日语— 1,234.56" },
  { value: "ko-KR", label: "\ud55c\uad6d\uc5b4 \u2014 1,234.56", labelZh: "韩语— 1,234.56" },
  { value: "zh-CN", label: "\u4e2d\u6587 (\u7b80\u4f53) \u2014 1,234.56", labelZh: "中文（简体）— 1,234.56" },
  { value: "zh-TW", label: "\u4e2d\u6587 (\u7e41\u9ad4) \u2014 1,234.56", labelZh: "中文（繁體）— 1,234.56" },
  { value: "hi-IN", label: "\u0939\u093f\u0928\u094d\u0926\u0940 \u2014 1,234.56", labelZh: "印地语— 1,234.56" },
  { value: "ne-NP", label: "\u0928\u0947\u092a\u093e\u0932\u0940 (Nepal) \u2014 1,234.56", labelZh: "尼泊尔语— 1,234.56" },
  { value: "en-NP", label: "English (Nepal) \u2014 1,234.56", labelZh: "英语（尼泊尔）— 1,234.56" },
];
