/**
 * Business assistant — dock / embedded chat with per-user history + stock answers.
 * Style: admin dark shell (gray-900 / gray-700), blue primary actions.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useI18n } from "../../hooks/useI18n";
import { useFormatCurrency } from "../../hooks/useFormatCurrency";
import { API_URL } from "../../config/api";
import {
  ASSISTANT_INTENTS,
  ASSISTANT_QUICK_CHIPS,
} from "../../lib/assistantIntents";
import {
  appendAssistantMessage,
  clearAllAssistantHistory,
  deleteAssistantSession,
  ensureCurrentSession,
  getAssistantUserKey,
  listAssistantSessions,
  startNewAssistantSession,
  switchAssistantSession,
} from "../../lib/assistantChatStore";

const COLLAPSED_KEY = "assistantDockCollapsed";

/** Parse SSE from fetch body; calls onEvent(eventName, data) for each frame. */
async function consumeAssistantSse(response, onEvent) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("No response body");
  const decoder = new TextDecoder();
  let buffer = "";
  let eventName = "message";
  let dataLines = [];

  const flush = () => {
    if (!dataLines.length && eventName === "message") return;
    const raw = dataLines.join("\n");
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { raw };
    }
    onEvent(eventName, data);
    eventName = "message";
    dataLines = [];
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split(/\r?\n/);
    buffer = parts.pop() || "";
    for (const line of parts) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).replace(/^ /, ""));
      } else if (line === "") {
        flush();
      }
    }
  }
  if (dataLines.length) flush();
}

function ThinkingProcess({ steps, live = false, defaultOpen = false, t }) {
  const [open, setOpen] = useState(defaultOpen || live);
  useEffect(() => {
    if (live) setOpen(true);
  }, [live, steps?.length]);
  if (!steps?.length) return null;
  return (
    <div
      className={`mt-2 rounded-lg border border-gray-700/80 bg-gray-900/50 text-[11px] text-gray-400 ${
        live ? "animate-pulse" : ""
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left hover:text-gray-300"
      >
        <span className="font-medium text-gray-300">
          {live ? t("assistant.thinking") : t("assistant.thinkingProcess")}
        </span>
        <span aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <ol className="px-2.5 pb-2 space-y-1.5 border-t border-gray-800 pt-1.5">
          {steps.map((s, i) => (
            <li key={s.id || `${s.title}-${i}`} className="flex gap-2">
              <span className="text-blue-400/80 shrink-0 tabular-nums">
                {i + 1}.
              </span>
              <span className="min-w-0">
                <span className="text-gray-300">{s.title}</span>
                {s.detail ? (
                  <span className="block text-gray-500 break-words">
                    {s.detail}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** 兼容 agent 旧深链 /admin/sales-orders → 现行 /admin/orders */
function normalizeAdminDeepLink(url) {
  if (!url || typeof url !== "string") return "/admin/orders";
  if (url.startsWith("/admin/sales-orders")) {
    return url.replace("/admin/sales-orders", "/admin/orders");
  }
  return url;
}

function intentById(id) {
  return ASSISTANT_INTENTS.find((i) => i.id === id);
}

function readCollapsed() {
  try {
    const v = localStorage.getItem(COLLAPSED_KEY);
    if (v === null) return false;
    return JSON.parse(v) === true;
  } catch {
    return false;
  }
}

function formatSessionTime(ts, locale) {
  try {
    return new Date(ts).toLocaleString(locale || undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function AssistantBody({
  compact = false,
  autoFocus = false,
  showFooter = true,
  tall = false,
}) {
  const { t, locale } = useI18n();
  const api = useApi();
  const navigate = useNavigate();
  const formatCurrency = useFormatCurrency();
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const userKey = useMemo(() => getAssistantUserKey(), []);

  const [query, setQuery] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [liveThinking, setLiveThinking] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [agentThreadId, setAgentThreadId] = useState(null);

  const quickIntents = useMemo(
    () => ASSISTANT_QUICK_CHIPS.map(intentById).filter(Boolean),
    [],
  );

  const refreshSessions = useCallback(() => {
    setSessions(listAssistantSessions(userKey));
  }, [userKey]);

  const loadCurrent = useCallback(() => {
    const { session } = ensureCurrentSession(userKey);
    setMessages(session?.messages || []);
    refreshSessions();
  }, [userKey, refreshSessions]);

  useEffect(() => {
    loadCurrent();
  }, [loadCurrent]);

  useEffect(() => {
    if (!autoFocus) return;
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [autoFocus]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, loading, liveThinking, showHistory]);

  const pushLocal = (entry) => {
    setMessages((prev) => [...prev, entry]);
  };

  const applyResult = (resolution, result, thinking) => {
    const payload = result?.data || {};
    const kind = payload.kind || "text";
    let textOut = resolution?.reply_hint || "";

    if (kind === "stock") {
      textOut = payload.items?.length
        ? t("assistant.stock.found", {
            search: payload.search,
            count: payload.items.length,
          })
        : t("assistant.stock.none", { search: payload.search || "" });
    } else if (kind === "buy_list") {
      textOut = t("assistant.insight.buyList", {
        count: payload.components_short ?? 0,
        value: formatCurrency(payload.total_estimated_buy_value || 0),
        so: payload.open_sales_orders_included ?? 0,
        wo: payload.open_production_orders_included ?? 0,
      });
    } else if (kind === "low_stock") {
      textOut = t("assistant.insight.lowStock", {
        count: payload.count ?? 0,
      });
    } else if (kind === "capacity") {
      textOut = t("assistant.insight.capacity", {
        overloaded: payload.overloaded_count ?? 0,
        hours: Number(payload.total_overload_hours || 0).toFixed(1),
        days: payload.window_days ?? 0,
      });
    } else if (kind === "command" && payload.summary) {
      const s = payload.summary;
      textOut = t("assistant.insight.command", {
        overdue: s.orders_overdue ?? 0,
        production: s.production_in_progress ?? 0,
        idle: s.resources_idle ?? 0,
      });
    } else if (kind === "navigate" && payload.path) {
      textOut = t("assistant.navigateHint", { path: payload.path });
    } else if (!textOut) {
      textOut = t("assistant.reply.done");
    }

    const reply = appendAssistantMessage(
      {
        role: "assistant",
        text: textOut,
        kind,
        payload: {
          ...payload,
          source: resolution?.source,
          thinking: thinking || [],
        },
      },
      userKey,
    );
    pushLocal(reply);
    refreshSessions();
  };

  const applyAgentResult = (agent, thinkingOverride) => {
    if (!agent) return;
    if (agent.thread_id) setAgentThreadId(agent.thread_id);
    const thinking = thinkingOverride || agent.thinking || [];

    if (agent.status === "needs_clarification") {
      const questions = agent.questions || [];
      const textOut =
        questions.map((q) => q.prompt).filter(Boolean).join("\n") ||
        t("assistant.confirmRequired");
      const reply = appendAssistantMessage(
        {
          role: "assistant",
          text: textOut,
          kind: "agent_clarify",
          payload: { agent, questions, thread_id: agent.thread_id, thinking },
        },
        userKey,
      );
      pushLocal(reply);
      refreshSessions();
      return;
    }

    if (agent.status === "failed" || agent.status === "cancelled") {
      const reply = appendAssistantMessage(
        {
          role: "assistant",
          text: t("assistant.routerFailed", {
            reason: agent.message || agent.error_code || agent.status,
          }),
          kind: "text",
          payload: { agent, thinking },
        },
        userKey,
      );
      pushLocal(reply);
      refreshSessions();
      return;
    }

    const markdown = agent.answer?.markdown || agent.message || "";
    const deepLinks = agent.answer?.deep_links || [];
    const reply = appendAssistantMessage(
      {
        role: "assistant",
        text: markdown || t("assistant.reply.done"),
        kind: "agent",
        payload: { agent, deepLinks, thinking },
      },
      userKey,
    );
    pushLocal(reply);
    refreshSessions();
  };

  const runQuery = async (raw, opts = {}) => {
    const text = (raw ?? query).trim();
    if (!text || loading) return;
    const displayText = (opts.displayText || text).trim();

    setQuery("");
    setShowHistory(false);
    const userMsg = appendAssistantMessage(
      { role: "user", text: displayText },
      userKey,
    );
    pushLocal(userMsg);
    setLoading(true);
    setLiveThinking([
      { id: "understand", title: t("assistant.thinkingStep.understand"), detail: displayText },
    ]);

    try {
      const body = {
        text,
        thread_id: opts.thread_id || agentThreadId || undefined,
        clarify_answers: opts.clarify_answers || undefined,
        local_only: Boolean(opts.local_only),
      };

      // Prefer SSE so UI can show thinking steps while waiting
      let data = null;
      const thinkingAcc = [];
      try {
        const res = await fetch(`${API_URL}/api/v1/assistant/run/stream`, {
          method: "POST",
          credentials: "include",
          headers: { Accept: "text/event-stream", "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`stream ${res.status}`);
        await consumeAssistantSse(res, (event, payload) => {
          if (event === "thinking") {
            thinkingAcc.push(payload);
            setLiveThinking([...thinkingAcc]);
          } else if (event === "tool_call" && payload?.tool) {
            const step = {
              id: `tool-${thinkingAcc.length}`,
              title: t("assistant.thinkingStep.tool"),
              detail: payload.tool,
            };
            thinkingAcc.push(step);
            setLiveThinking([...thinkingAcc]);
          } else if (event === "end") {
            data = payload;
          } else if (event === "error" && !data) {
            data = {
              source: "agent",
              agent: {
                status: "failed",
                error_code: payload?.error_code,
                message: payload?.message,
                thinking: thinkingAcc,
              },
            };
          }
        });
      } catch {
        data = await api.post("/api/v1/assistant/run", body);
      }

      if (data?.source === "agent") {
        const agent = data.agent || {};
        applyAgentResult(
          agent,
          (agent.thinking && agent.thinking.length ? agent.thinking : null) ||
            (thinkingAcc.length ? thinkingAcc : undefined),
        );
        return;
      }

      const resolution = data?.resolution || {};
      const result = data?.result;

      if (!result || !result.ok) {
        const err = result?.error || "";
        const hint = resolution.reply_hint || "";
        if (err === "confirm_required") {
          const pending = result.data || {
            tool: resolution.tool,
            args: resolution.args || {},
          };
          const reply = appendAssistantMessage(
            {
              role: "assistant",
              text: t("assistant.confirmRequired"),
              kind: "confirm",
              payload: { pending, resolution },
            },
            userKey,
          );
          pushLocal(reply);
          refreshSessions();
          return;
        }

        let msg = t("assistant.noMatch");
        if (err) {
          msg = t("assistant.routerFailed", { reason: err });
        } else if (hint === "ai_not_configured") {
          msg = t("assistant.needAiConfig");
        } else if (hint === "no_tools_configured") {
          msg = t("assistant.noTools");
        } else if (hint && hint !== "low_confidence") {
          msg = t("assistant.routerFailed", { reason: hint });
        }
        const reply = appendAssistantMessage(
          {
            role: "assistant",
            text: msg,
            kind: "text",
            payload: { resolution, thinking: thinkingAcc },
          },
          userKey,
        );
        pushLocal(reply);
        refreshSessions();
        return;
      }

      applyResult(resolution, result, thinkingAcc);
    } catch (err) {
      const reply = appendAssistantMessage(
        {
          role: "assistant",
          text: t("assistant.routerFailed", {
            reason: err.message || "error",
          }),
          kind: "text",
        },
        userKey,
      );
      pushLocal(reply);
      refreshSessions();
    } finally {
      setLoading(false);
      setLiveThinking([]);
    }
  };

  const confirmPending = async (msg) => {
    const pending = msg?.payload?.pending;
    if (!pending?.tool || loading) return;
    setLoading(true);
    try {
      const result = await api.post("/api/v1/assistant/execute", {
        tool: pending.tool,
        args: pending.args || {},
        confirmed: true,
      });
      if (!result?.ok) {
        const reply = appendAssistantMessage(
          {
            role: "assistant",
            text: t("assistant.routerFailed", {
              reason: result?.error || "error",
            }),
            kind: "text",
          },
          userKey,
        );
        pushLocal(reply);
        refreshSessions();
        return;
      }
      applyResult(msg.payload?.resolution || { tool: pending.tool }, result);
    } catch (err) {
      const reply = appendAssistantMessage(
        {
          role: "assistant",
          text: t("assistant.routerFailed", {
            reason: err.message || "error",
          }),
          kind: "text",
        },
        userKey,
      );
      pushLocal(reply);
      refreshSessions();
    } finally {
      setLoading(false);
    }
  };

  const insightLine = (intentId, insights) => {
    const data = insights?.[intentId];
    if (!data) return null;
    if (data.kind === "buy_list") {
      return t("assistant.insight.buyList", {
        count: data.components_short,
        value: formatCurrency(data.total_estimated_buy_value || 0),
        so: data.open_sales_orders_included,
        wo: data.open_production_orders_included,
      });
    }
    if (data.kind === "low_stock") {
      return t("assistant.insight.lowStock", { count: data.count });
    }
    if (data.kind === "capacity") {
      return t("assistant.insight.capacity", {
        overloaded: data.overloaded_count,
        hours: Number(data.total_overload_hours || 0).toFixed(1),
        days: data.window_days,
      });
    }
    if (data.kind === "command" && data.summary) {
      const s = data.summary;
      return t("assistant.insight.command", {
        overdue: s.orders_overdue ?? 0,
        production: s.production_in_progress ?? 0,
        idle: s.resources_idle ?? 0,
      });
    }
    return null;
  };

  const renderAssistantPayload = (msg) => {
    if (msg.kind === "agent_clarify" && msg.payload?.questions?.length) {
      return (
        <div className="mt-2 space-y-2">
          {msg.payload.questions.map((q) => (
            <div key={q.id || q.prompt} className="space-y-1.5">
              {(q.suggestions || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {q.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={loading}
                      onClick={() =>
                        runQuery(s, {
                          thread_id: msg.payload.thread_id || agentThreadId,
                          clarify_answers: { [q.id || "answer"]: s },
                        })
                      }
                      className="px-2.5 py-1 text-xs rounded-lg border border-gray-600 bg-gray-800 hover:border-blue-500/50 text-gray-200 disabled:opacity-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      );
    }

    if (msg.kind === "agent" && msg.payload?.deepLinks?.length) {
      return (
        <div className="mt-2 flex flex-wrap gap-2">
          {msg.payload.deepLinks.map((link, idx) => {
            const href = normalizeAdminDeepLink(link.url);
            return (
              <button
                key={`${href}-${idx}`}
                type="button"
                onClick={() => navigate(href)}
                className="inline-flex items-center gap-1 text-sm text-blue-400 hover:text-blue-300"
              >
                <span>{link.label || t("assistant.open")}</span>
                <span aria-hidden="true">→</span>
              </button>
            );
          })}
        </div>
      );
    }

    if (msg.kind === "confirm" && msg.payload?.pending) {
      return (
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => confirmPending(msg)}
            className="px-3 py-1.5 text-xs rounded-lg bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
          >
            {t("assistant.confirmAction")}
          </button>
          <span className="text-[11px] text-gray-500 self-center">
            {msg.payload.pending.tool}
          </span>
        </div>
      );
    }

    if (msg.kind === "navigate" && msg.payload?.path) {
      return (
        <button
          type="button"
          onClick={() => navigate(msg.payload.path)}
          className="mt-2 inline-flex items-center gap-1 text-sm text-blue-400 hover:text-blue-300"
        >
          <span>{msg.payload.label || t("assistant.open")}</span>
          <span aria-hidden="true">→</span>
        </button>
      );
    }

    if (msg.kind === "stock" && msg.payload) {
      const { items, error } = msg.payload;
      if (error) {
        return (
          <p className="text-xs text-red-400 mt-2">{t("assistant.stock.error")}</p>
        );
      }
      if (!items?.length) return null;
      return (
        <ul className="mt-2 space-y-1.5">
          {items.map((it) => (
            <li key={it.id}>
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/admin/items?q=${encodeURIComponent(it.sku || it.name || "")}`,
                  )
                }
                className="w-full text-left rounded-lg border border-gray-700 bg-gray-900/60 hover:border-blue-500/50 px-2.5 py-2 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm text-white truncate">{it.name}</div>
                    <div className="text-[11px] text-gray-500 font-mono">
                      {it.sku}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-semibold text-emerald-400">
                      {t("assistant.stock.onHand", {
                        qty: it.on_hand_qty,
                        unit: it.unit,
                      })}
                    </div>
                    <div className="text-[11px] text-gray-400">
                      {t("assistant.stock.available", {
                        qty: it.available_qty,
                        unit: it.unit,
                      })}
                    </div>
                    {it.needs_reorder && (
                      <div className="text-[11px] text-amber-400 mt-0.5">
                        {t("assistant.stock.reorder")}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      );
    }

    if (msg.kind === "intents" && msg.payload?.intents) {
      const insights = msg.payload.insights || {};
      return (
        <ul className="mt-2 space-y-1.5">
          {msg.payload.intents.map((id) => {
            const intent = intentById(id);
            if (!intent) return null;
            const line = insightLine(id, insights);
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => navigate(intent.path)}
                  className="w-full text-left rounded-lg border border-gray-700 bg-gray-900/60 hover:border-blue-500/50 px-2.5 py-2 transition-colors group"
                >
                  <div className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm text-white group-hover:text-blue-300">
                        {t(intent.titleKey)}
                      </div>
                      <div className="text-[11px] text-gray-400">
                        {t(intent.descKey)}
                      </div>
                      {line && (
                        <div className="text-[11px] text-gray-500 mt-1">{line}</div>
                      )}
                    </div>
                    <span className="text-blue-400 text-xs shrink-0">
                      {t("assistant.open")} →
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      );
    }
    return null;
  };

  const inputClass = compact
    ? "flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
    : "flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500";

  const threadMax = tall
    ? "max-h-[min(48vh,26rem)]"
    : compact
      ? "max-h-[min(36vh,18rem)]"
      : "max-h-[min(40vh,22rem)]";

  return (
    <div data-zh-skip>
      <div className="flex items-center gap-2 mb-3">
        <button
          type="button"
          onClick={() => {
            setShowHistory((v) => !v);
            refreshSessions();
          }}
          className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
            showHistory
              ? "border-blue-500 text-blue-300 bg-blue-500/10"
              : "border-gray-700 text-gray-400 hover:text-white hover:border-gray-500"
          }`}
        >
          {t("assistant.history")}
        </button>
        <button
          type="button"
          onClick={() => {
            const session = startNewAssistantSession(userKey);
            setMessages(session.messages);
            setShowHistory(false);
            refreshSessions();
            inputRef.current?.focus();
          }}
          className="px-2.5 py-1 text-xs rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 transition-colors"
        >
          {t("assistant.newChat")}
        </button>
      </div>

      {showHistory ? (
        <div
          className={`${threadMax} overflow-y-auto mb-3 space-y-2 border border-gray-800 rounded-lg p-2`}
        >
          {sessions.length === 0 ? (
            <p className="text-xs text-gray-500 p-2">{t("assistant.historyEmpty")}</p>
          ) : (
            sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-start gap-2 rounded-lg bg-gray-800/50 border border-gray-700 px-2.5 py-2"
              >
                <button
                  type="button"
                  className="flex-1 text-left min-w-0"
                  onClick={() => {
                    const session = switchAssistantSession(s.id, userKey);
                    setMessages(session?.messages || []);
                    setShowHistory(false);
                  }}
                >
                  <div className="text-sm text-white truncate">
                    {s.title || t("assistant.untitledChat")}
                  </div>
                  <div className="text-[11px] text-gray-500">
                    {formatSessionTime(s.updatedAt, locale)} ·{" "}
                    {t("assistant.messageCount", {
                      count: s.messages?.length || 0,
                    })}
                  </div>
                </button>
                <button
                  type="button"
                  className="text-[11px] text-gray-500 hover:text-red-400 shrink-0"
                  onClick={() => {
                    deleteAssistantSession(s.id, userKey);
                    loadCurrent();
                  }}
                  aria-label={t("assistant.deleteChat")}
                >
                  {t("assistant.deleteChat")}
                </button>
              </div>
            ))
          )}
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!window.confirm(t("assistant.clearHistoryConfirm"))) return;
                clearAllAssistantHistory(userKey);
                const session = startNewAssistantSession(userKey);
                setMessages(session.messages);
                refreshSessions();
              }}
              className="w-full text-xs text-gray-500 hover:text-red-400 py-1"
            >
              {t("assistant.clearHistory")}
            </button>
          )}
        </div>
      ) : (
        <div
          ref={listRef}
          className={`${threadMax} overflow-y-auto mb-3 space-y-2.5 pr-0.5`}
        >
          {messages.length === 0 && (
            <div>
              <p className="text-xs text-gray-500 mb-2">
                {t("assistant.quickHints")}
              </p>
              <div className="flex flex-wrap gap-2 mb-2">
                {quickIntents.map((intent) => (
                  <button
                    key={intent.id}
                    type="button"
                    onClick={() =>
                      runQuery(intent.matchQuery || t(intent.titleKey), {
                        displayText: t(intent.titleKey),
                      })
                    }
                    className="px-2.5 py-1 text-xs rounded-full bg-gray-800 border border-gray-700 text-gray-300 hover:border-blue-500 hover:text-white transition-colors"
                  >
                    {t(intent.titleKey)}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-600">
                {t("assistant.stock.hint")}
              </p>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[95%] rounded-xl px-3 py-2 text-sm ${
                  msg.role === "user"
                    ? "bg-blue-600 text-white"
                    : "bg-gray-800 border border-gray-700 text-gray-200"
                }`}
              >
                {msg.role === "assistant" &&
                  msg.payload?.thinking?.length > 0 && (
                    <ThinkingProcess
                      steps={msg.payload.thinking}
                      t={t}
                      defaultOpen={false}
                    />
                  )}
                <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                {msg.role === "assistant" && renderAssistantPayload(msg)}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="max-w-[95%] rounded-xl px-3 py-2 text-sm bg-gray-800 border border-gray-700">
                <ThinkingProcess steps={liveThinking} live t={t} defaultOpen />
              </div>
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          runQuery();
        }}
        className="flex gap-2"
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("assistant.placeholder")}
          className={inputClass}
          data-assistant-input
          disabled={loading}
        />
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium shrink-0"
        >
          {loading ? t("assistant.searching") : t("assistant.send")}
        </button>
      </form>

      {showFooter && (
        <p className="text-[11px] text-gray-600 pt-2 mt-2 border-t border-gray-800">
          {t("assistant.footer")}
        </p>
      )}
    </div>
  );
}

/**
 * @param {{ expandSignal?: number, variant?: "dock" | "embedded", bare?: boolean }} props
 */
export default function AssistantDialog({
  expandSignal = 0,
  variant = "dock",
  bare = false,
}) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(readCollapsed);

  useEffect(() => {
    if (variant !== "dock") return;
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed));
  }, [collapsed, variant]);

  useEffect(() => {
    if (variant !== "dock" || !expandSignal) return;
    setCollapsed(false);
  }, [expandSignal, variant]);

  if (variant === "embedded") {
    if (bare) {
      return (
        <section
          className="bg-gray-900 border border-gray-700 rounded-xl p-4 sm:p-5"
          aria-label={t("assistant.title")}
          data-zh-skip
        >
          <p className="text-sm text-gray-400 mb-4">{t("assistant.subtitle")}</p>
          <AssistantBody tall autoFocus showFooter />
        </section>
      );
    }
    return (
      <section
        className="bg-gray-900 border border-gray-700 rounded-xl overflow-hidden"
        aria-label={t("assistant.title")}
        data-zh-skip
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-800">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 shrink-0">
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
                d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white">
              {t("assistant.title")}
            </h2>
            <p className="text-xs text-gray-400">{t("assistant.subtitle")}</p>
          </div>
        </div>
        <div className="p-4">
          <AssistantBody tall showFooter />
        </div>
      </section>
    );
  }

  if (collapsed) {
    return (
      <div
        className="fixed bottom-0 right-0 z-40 flex justify-end pointer-events-none px-3 pb-3 sm:px-4 sm:pb-4"
        data-zh-skip
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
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
            onClick={() => setCollapsed(true)}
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

        <div className="p-4">
          <AssistantBody compact autoFocus showFooter />
        </div>
      </div>
    </div>
  );
}
