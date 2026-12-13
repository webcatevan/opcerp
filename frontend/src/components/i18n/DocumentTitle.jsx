import { useEffect } from "react";
import { useI18n } from "../../hooks/useI18n";

/** Keeps <title> and <html lang> in sync with company locale. */
export default function DocumentTitle() {
  const { t, messageLocale } = useI18n();

  useEffect(() => {
    document.title = t("app.documentTitle");
    const lang =
      messageLocale === "zh-CN"
        ? "zh-CN"
        : messageLocale === "zh-TW"
          ? "zh-Hant"
          : "en";
    document.documentElement.lang = lang;
  }, [t, messageLocale]);

  return null;
}
