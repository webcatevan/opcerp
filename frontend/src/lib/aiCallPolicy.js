/**
 * When to prompt before calling AI.
 *
 * EXPLICIT — user clicked an AI control (测试连接、用 AI 识别、刷新模型列表…).
 *   Call the API directly; do not use useAiAutoConfirm.
 *
 * AUTO — the app triggers AI while handling business content (upload/save/
 *   background parse, field enhance, etc.).
 *   await useAiAutoConfirm()({ purpose, providerLabel }) first; abort if false.
 */

export const AI_CALL_MODE = Object.freeze({
  EXPLICIT: "explicit",
  AUTO: "auto",
});

const PROVIDER_LABELS = {
  anthropic: "Anthropic Claude",
  ollama: "Ollama（本地）",
  deepseek: "DeepSeek",
  bailian: "阿里云百炼",
  volcano: "火山引擎",
};

/** Human-readable label for confirm dialogs / status text. */
export function aiProviderLabel(provider) {
  if (!provider) return "已配置的 AI";
  return PROVIDER_LABELS[provider] || provider;
}

/** True when this call path should show the auto-confirm dialog. */
export function shouldConfirmAiCall(mode) {
  return mode === AI_CALL_MODE.AUTO;
}
