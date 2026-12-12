import { useCallback, useMemo } from "react";
import { useLocale } from "../contexts/LocaleContext";
import { resolveMessageLocale, translateKey } from "../i18n/messages";

/**
 * Key-based i18n: t("customers.empty.description")
 */
export function useI18n() {
  const { locale } = useLocale();
  const messageLocale = useMemo(() => resolveMessageLocale(locale), [locale]);

  const t = useCallback(
    (key, vars) => translateKey(locale, key, vars),
    [locale],
  );

  return { t, locale, messageLocale };
}
