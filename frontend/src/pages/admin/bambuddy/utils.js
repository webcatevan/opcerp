export const DEFAULT_BAMBUDDY_URL = "http://127.0.0.1:8080";

export function formatDate(value, neverLabel = "Never") {
  if (!value) return neverLabel;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

/** @param {object} result @param {(key: string, vars?: object) => string} t */
export function getSyncMessage(result, t) {
  if (typeof result?.synced === "number") {
    return t("bambuddy.toast.syncedCount", { count: result.synced });
  }
  return t("bambuddy.toast.syncComplete");
}
