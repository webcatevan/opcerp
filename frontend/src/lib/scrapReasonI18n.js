/**
 * Translate scrap-reason name/description by stable `code`.
 * Seeded reasons have messages under scrapReasons.data.{code}.*;
 * custom reasons fall back to the DB English fields.
 */

export function scrapReasonName(t, reason) {
  if (!reason) return "";
  const code = reason.code || reason;
  if (typeof reason === "string") {
    const key = `scrapReasons.data.${code}.name`;
    const translated = t(key);
    return translated === key ? code : translated;
  }
  const key = `scrapReasons.data.${code}.name`;
  const translated = t(key);
  return translated === key ? reason.name || code : translated;
}

export function scrapReasonDescription(t, reason) {
  if (!reason || typeof reason === "string") return "";
  const code = reason.code;
  if (!code) return reason.description || "";
  const key = `scrapReasons.data.${code}.description`;
  const translated = t(key);
  return translated === key ? reason.description || "" : translated;
}
