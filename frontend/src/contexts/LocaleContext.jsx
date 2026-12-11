/* eslint-disable react-refresh/only-export-components */
/**
 * LocaleContext — company locale and currency settings.
 *
 * Fetches /api/v1/settings/company (cookie-auth) once at mount and provides:
 *   { currency_code, locale, weight_unit, updateLocaleSettings }
 *
 * Falls back to USD / en-US / oz when not authenticated or fetch fails.
 * Cached in localStorage so a refresh with zh-* does not flash English UI.
 *
 * Usage:
 *   const { currency_code, locale, weight_unit } = useLocale();
 *
 * After saving settings in AdminSettings, call updateLocaleSettings() so all
 * components reflect the new locale without a full page reload.
 */
import { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import { API_URL } from "../config/api";
import { setLocaleDefaults } from "../lib/number";
import { normalizeWeightUnit } from "../lib/weightUnit";

const DEFAULTS = { currency_code: "USD", locale: "en-US", weight_unit: "oz" };
const CACHE_KEY = "filaops.localeSettings";

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      currency_code: parsed.currency_code || DEFAULTS.currency_code,
      locale: parsed.locale || DEFAULTS.locale,
      weight_unit: normalizeWeightUnit(parsed.weight_unit || DEFAULTS.weight_unit),
    };
  } catch {
    return null;
  }
}

function writeCache(settings) {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        currency_code: settings.currency_code,
        locale: settings.locale,
        weight_unit: normalizeWeightUnit(settings.weight_unit),
      }),
    );
  } catch {
    // ignore quota / private mode
  }
}

const initialSettings = readCache() || DEFAULTS;

const LocaleContext = createContext({
  ...DEFAULTS,
  updateLocaleSettings: () => {},
});

export function LocaleProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    setLocaleDefaults(initialSettings.currency_code, initialSettings.locale);
    return initialSettings;
  });

  const applySettings = useCallback((currency_code, locale, weight_unit) => {
    const next = {
      currency_code: currency_code || DEFAULTS.currency_code,
      locale: locale || DEFAULTS.locale,
      weight_unit: normalizeWeightUnit(weight_unit || DEFAULTS.weight_unit),
    };
    setLocaleDefaults(next.currency_code, next.locale);
    writeCache(next);
    setSettings(next);
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetch(`${API_URL}/api/v1/settings/company`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        applySettings(data.currency_code, data.locale, data.weight_unit);
      })
      .catch(() => {
        // Unauthenticated or network error — keep cache/defaults
      });

    return () => {
      cancelled = true;
    };
  }, [applySettings]);

  useEffect(() => {
    const refresh = () => {
      fetch(`${API_URL}/api/v1/settings/company`, { credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data) return;
          applySettings(data.currency_code, data.locale, data.weight_unit);
        })
        .catch(() => {});
    };
    window.addEventListener("filaops-locale-refresh", refresh);
    return () => window.removeEventListener("filaops-locale-refresh", refresh);
  }, [applySettings]);

  const updateLocaleSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = {
        ...prev,
        ...patch,
        weight_unit: normalizeWeightUnit(
          patch.weight_unit !== undefined ? patch.weight_unit : prev.weight_unit,
        ),
      };
      setLocaleDefaults(next.currency_code, next.locale);
      writeCache(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ ...settings, updateLocaleSettings }),
    [settings, updateLocaleSettings],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}

export default LocaleContext;
