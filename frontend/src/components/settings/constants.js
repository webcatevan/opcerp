/**
 * Settings constants — shared across settings components.
 *
 * Extracted from AdminSettings.jsx (ARCHITECT-002)
 */

// Format phone number as (XXX) XXX-XXXX
export const formatPhoneNumber = (value) => {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (digits.length === 0) return "";
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
};

// Common timezones (grouped by region)
export const timezoneOptions = [
  // Asia first for China deployments
  { value: "Asia/Shanghai", label: "China - Shanghai (CST)", labelZh: "中国 — 上海（北京时间）" },
  { value: "Asia/Hong_Kong", label: "Hong Kong (HKT)", labelZh: "中国香港" },
  { value: "Asia/Taipei", label: "Taiwan - Taipei (CST)", labelZh: "中国台湾 — 台北" },
  { value: "Asia/Singapore", label: "Singapore (SGT)", labelZh: "新加坡" },
  { value: "Asia/Tokyo", label: "Japan - Tokyo (JST)", labelZh: "日本 — 东京" },
  { value: "Asia/Seoul", label: "South Korea - Seoul (KST)", labelZh: "韩国 — 首尔" },
  { value: "Asia/Dubai", label: "UAE - Dubai (GST)", labelZh: "阿联酋 — 迪拜" },
  { value: "Asia/Kolkata", label: "India - IST", labelZh: "印度" },
  { value: "Asia/Kathmandu", label: "Nepal - Kathmandu (NPT, UTC+5:45)", labelZh: "尼泊尔 — 加德满都" },
  // Americas
  { value: "America/New_York", label: "US - Eastern Time (ET)", labelZh: "美国 — 东部时间" },
  { value: "America/Chicago", label: "US - Central Time (CT)", labelZh: "美国 — 中部时间" },
  { value: "America/Denver", label: "US - Mountain Time (MT)", labelZh: "美国 — 山地时间" },
  { value: "America/Phoenix", label: "US - Arizona (no DST)", labelZh: "美国 — 亚利桑那" },
  { value: "America/Los_Angeles", label: "US - Pacific Time (PT)", labelZh: "美国 — 太平洋时间" },
  { value: "America/Anchorage", label: "US - Alaska Time (AKT)", labelZh: "美国 — 阿拉斯加" },
  { value: "Pacific/Honolulu", label: "US - Hawaii Time (HT)", labelZh: "美国 — 夏威夷" },
  { value: "America/Toronto", label: "Canada - Eastern", labelZh: "加拿大 — 东部" },
  { value: "America/Vancouver", label: "Canada - Pacific", labelZh: "加拿大 — 太平洋" },
  { value: "America/Mexico_City", label: "Mexico - Central", labelZh: "墨西哥 — 中部" },
  { value: "America/Sao_Paulo", label: "Brazil - Sao Paulo", labelZh: "巴西 — 圣保罗" },
  // Europe
  { value: "Europe/London", label: "UK - London (GMT/BST)", labelZh: "英国 — 伦敦" },
  { value: "Europe/Paris", label: "Europe - Central (CET)", labelZh: "欧洲中部 — 巴黎" },
  { value: "Europe/Berlin", label: "Germany - Berlin", labelZh: "德国 — 柏林" },
  { value: "Europe/Amsterdam", label: "Netherlands - Amsterdam", labelZh: "荷兰 — 阿姆斯特丹" },
  // Australia & Pacific
  { value: "Australia/Perth", label: "Australia - Perth (AWST)", labelZh: "澳大利亚 — 珀斯" },
  { value: "Australia/Adelaide", label: "Australia - Adelaide (ACST)", labelZh: "澳大利亚 — 阿德莱德" },
  { value: "Australia/Sydney", label: "Australia - Sydney (AEST)", labelZh: "澳大利亚 — 悉尼" },
  { value: "Australia/Brisbane", label: "Australia - Brisbane (no DST)", labelZh: "澳大利亚 — 布里斯班" },
  { value: "Australia/Melbourne", label: "Australia - Melbourne (AEST)", labelZh: "澳大利亚 — 墨尔本" },
  { value: "Pacific/Auckland", label: "New Zealand (NZST)", labelZh: "新西兰 — 奥克兰" },
  // UTC
  { value: "UTC", label: "UTC (Coordinated Universal Time)", labelZh: "UTC（协调世界时）" },
];
