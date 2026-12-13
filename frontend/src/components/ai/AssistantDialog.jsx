/**
 * Business assistant — bottom dock (default expanded, collapsible).
 * Style: admin dark shell (gray-900 / gray-700), blue primary actions.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useI18n } from "../../hooks/useI18n";
import { useFormatCurrency } from "../../hooks/useFormatCurrency";
import {
  ASSISTANT_INTENTS,
  ASSISTANT_QUICK_CHIPS,
  fetchAssistantInsight,
  matchAssistantIntents,
} from "../../lib/assistantIntents";

const COLLAPSED_KEY = "assistantDockCollapsed";

function intentById(id) {
  return ASSISTANT_INTENTS.find((i) => i.id === id);
}

function readCollapsed() {
  try {
    const v = localStorage.getItem(COLLAPSED_KEY);
    if (v === null) return false; // start expanded
    return JSON.parse(v) === true;
  } catch {
    return false;
  }
}

export default function AssistantDialog({ expandSignal = 0 }) {
  const { t } = useI18n();
  const api = useApi();
  const navigate = useNavigate();
  const formatCurrency = useFormatCurrency();
  const inputRef = useRef(null);

  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState([]);
  const [insights, setInsights] = useState({});
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const quickIntents = useMemo(
    () => ASSISTANT_QUICK_CHIPS.map(intentById).filter(Boolean),
    [],
  );

  useEffect(() => {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed));
  }, [collapsed]);

  // External expand (e.g. Ctrl+J)
  useEffect(() => {
    if (!expandSignal) return;
    setCollapsed(false);
  }, [expandSignal]);

  useEffect(() => {
    if (collapsed) return;
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [collapsed]);

  const setExpanded = () => setCollapsed(false);
  const setCollapsedTrue = () => setCollapsed(true);

  const runSearch = async (raw) => {
    const text = (raw ?? query).trim();
    setQuery(text);
    setSearched(true);
    if (!text) {
      setMatches([]);
      setInsights({});
      return;
    }

    const found = matchAssistantIntents(text);
    setMatches(found);
    setLoading(true);
    try {
      const next = {};
      await Promise.all(
        found
          .filter((m) => m.fetch)
          .map(async (m) => {
            next[m.id] = await fetchAssistantInsight(api, m.fetch);
          }),
      );
      setInsights(next);
    } finally {
      setLoading(false);
    }
  };

  const go = (path) => {
    navigate(path);
  };

  const renderInsight = (intent) => {
    const data = insights[intent.id];
    if (!data) return null;

    if (data.kind === "buy_list") {
      return (
        <p className="text-xs text-gray-400 mt-2">
          {t("assistant.insight.buyList", {
            count: data.components_short,
            value: formatCurrency(data.total_estimated_buy_value || 0),
            so: data.open_sales_orders_included,
            wo: data.open_production_orders_included,
          })}
        </p>
      );
    }
    if (data.kind === "low_stock") {
      return (
        <p className="text-xs text-gray-400 mt-2">
          {t("assistant.insight.lowStock", { count: data.count })}
        </p>
      );
    }
    if (data.kind === "capacity") {
      return (
        <p className="text-xs text-gray-400 mt-2">
          {t("assistant.insight.capacity", {
            overloaded: data.overloaded_count,
            hours: Number(data.total_overload_hours || 0).toFixed(1),
            days: data.window_days,
          })}
        </p>
      );
    }
    if (data.kind === "command" && data.summary) {
      const s = data.summary;
      return (
        <p className="text-xs text-gray-400 mt-2">
          {t("assistant.insight.command", {
            overdue: s.orders_overdue ?? 0,
            production: s.production_in_progress ?? 0,
            idle: s.resources_idle ?? 0,
          })}
        </p>
      );
    }
    return null;
  };

  // Collapsed: slim bottom bar
  if (collapsed) {
    return (
      <div
        className="fixed bottom-0 right-0 z-40 flex justify-end pointer-events-none px-3 pb-3 sm:px-4 sm:pb-4"
        data-zh-skip
      >
        <button
          type="button"
          onClick={setExpanded}
          className="pointer-events-auto flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-white shadow-lg hover:border-blue-500/60 transition-colors"
          aria-expanded={false}
          aria-label={t("assistant.expand")}
          title={`${t("assistant.expand")} (Ctrl+J)`}
        >
          <svg
            className="w-4 h-4 text-blue-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
            />
          </svg>
          <span className="text-sm font-medium">{t("assistant.title")}</span>
          <svg
            className="w-4 h-4 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 15l7-7 7 7"
            />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed bottom-0 right-0 z-40 flex justify-end pointer-events-none px-3 pb-3 sm:px-4 sm:pb-4"
      data-zh-skip
    >
      <div
        className="pointer-events-auto w-[min(100vw-1.5rem,28rem)] bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden"
        role="dialog"
        aria-label={t("assistant.title")}
        aria-expanded={true}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-gray-800">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">
              {t("assistant.title")}
            </h3>
            <p className="text-xs text-gray-400 truncate">
              {t("assistant.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={setCollapsedTrue}
            className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors"
            aria-label={t("assistant.collapse")}
            title={t("assistant.collapse")}
          >
            <span className="hidden sm:inline">{t("assistant.collapse")}</span>
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </button>
        </div>

        <div className="p-4 max-h-[min(52vh,28rem)] overflow-y-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch();
            }}
            className="flex gap-2 mb-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("assistant.placeholder")}
              className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium shrink-0"
            >
              {loading ? t("assistant.searching") : t("assistant.search")}
            </button>
          </form>

          {!searched && (
            <div className="mb-3">
              <div className="text-xs text-gray-500 mb-2">
                {t("assistant.quickHints")}
              </div>
              <div className="flex flex-wrap gap-2">
                {quickIntents.map((intent) => (
                  <button
                    key={intent.id}
                    type="button"
                    onClick={() => runSearch(t(intent.titleKey))}
                    className="px-2.5 py-1 text-xs rounded-full bg-gray-800 border border-gray-700 text-gray-300 hover:border-blue-500 hover:text-white transition-colors"
                  >
                    {t(intent.titleKey)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {searched && matches.length === 0 && !loading && (
            <div className="bg-gray-800/60 border border-gray-700 rounded-lg p-3 text-sm text-gray-400 mb-3">
              {t("assistant.noMatch")}
            </div>
          )}

          {matches.length > 0 && (
            <ul className="space-y-2 mb-3">
              {matches.map((intent) => (
                <li key={intent.id}>
                  <button
                    type="button"
                    onClick={() => go(intent.path)}
                    className="w-full text-left bg-gray-800 hover:bg-gray-800/80 border border-gray-700 hover:border-blue-500/60 rounded-xl px-3.5 py-2.5 transition-colors group"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm text-white font-medium group-hover:text-blue-300">
                          {t(intent.titleKey)}
                        </div>
                        <div className="text-xs text-gray-400 mt-0.5">
                          {t(intent.descKey)}
                        </div>
                        {loading && intent.fetch ? (
                          <p className="text-xs text-gray-500 mt-1.5">
                            {t("assistant.loadingInsight")}
                          </p>
                        ) : (
                          renderInsight(intent)
                        )}
                      </div>
                      <span className="text-blue-400 text-xs shrink-0 mt-0.5">
                        {t("assistant.open")} →
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <p className="text-[11px] text-gray-600 pt-2 border-t border-gray-800">
            {t("assistant.footer")}
          </p>
        </div>
      </div>
    </div>
  );
}
