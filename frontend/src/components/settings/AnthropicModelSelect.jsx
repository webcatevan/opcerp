/**
 * AnthropicModelSelect - Claude model dropdown for the AI settings.
 *
 * The list comes from the backend (GET /settings/ai/anthropic-models), which
 * asks Anthropic which models the saved API key can use. Nothing here is
 * hard-coded, so the list stays current as Anthropic adds and retires models.
 *
 * The saved model always stays selectable. When Anthropic's list does not
 * include it, it is marked "not listed by Anthropic (may be retired)"; when
 * the list could not be loaded, the page says the model was not checked.
 */
import { useEffect, useState } from "react";
import { API_URL } from "../../config/api";

const DEFAULT_PRICING_URL = "https://platform.claude.com/docs/en/about-claude/pricing";

function optionLabel(model, recommended) {
  const name = model.display_name && model.display_name !== model.id
    ? `${model.display_name} (${model.id})`
    : model.id;
  const notes = [];
  if (model.id === recommended) notes.push("推荐");
  if (model.lifecycle === "deprecated") notes.push("已弃用，即将下线");
  return notes.length ? `${name} - ${notes.join("，")}` : name;
}

/** Fetch the model list. Resolves to the next component state; never throws. */
async function requestModels(refresh) {
  try {
    const query = refresh ? "?refresh=true" : "";
    const response = await fetch(`${API_URL}/api/v1/settings/ai/anthropic-models${query}`, {
      credentials: "include",
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.detail || `错误 ${response.status}`);
    }
    return { status: "ready", data: await response.json(), error: null };
  } catch (error) {
    return { status: "failed", data: null, error: error.message || "请求失败" };
  }
}

export default function AnthropicModelSelect({ value, savedModel, onChange, apiKeyMasked }) {
  const [state, setState] = useState({ status: "loading", data: null, error: null });

  // Load on mount and again when a different key is saved. A late answer for
  // an older key is dropped.
  useEffect(() => {
    let current = true;
    requestModels(false).then((next) => {
      if (current) setState(next);
    });
    return () => {
      current = false;
    };
  }, [apiKeyMasked]);

  const refreshModels = async () => {
    setState((prev) => ({ ...prev, status: "loading" }));
    setState(await requestModels(true));
  };

  const data = state.data;
  const models = data?.models || [];
  const listedIds = new Set(models.map((m) => m.id));
  const fromAnthropic = data?.source === "anthropic";
  const recommended = data?.recommended;
  const pricingUrl = data?.pricing_url || DEFAULT_PRICING_URL;

  // Keep the saved and the current value selectable even if no list has them.
  const extraIds = [...new Set([savedModel, value].filter((id) => id && !listedIds.has(id)))];
  const unlistedLabel = fromAnthropic
    ? "未出现在 Anthropic 列表中（可能已下线）"
    : "已保存，尚未向 Anthropic 核对";
  const valueIsUnlisted = Boolean(value) && !listedIds.has(value);

  return (
    <div>
      <label htmlFor="ai_anthropic_model" className="block text-sm font-medium text-gray-300 mb-1">
        模型
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <select
          id="ai_anthropic_model"
          name="ai_anthropic_model"
          value={value || ""}
          onChange={onChange}
          disabled={state.status === "loading" && !data}
          className="w-full md:w-auto md:min-w-[28rem] max-w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
        >
          {!value && <option value="">选择模型</option>}
          {extraIds.map((id) => (
            <option key={`unlisted-${id}`} value={id}>
              {`${id} - ${unlistedLabel}`}
            </option>
          ))}
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {optionLabel(model, recommended)}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={refreshModels}
          disabled={state.status === "loading"}
          className="text-sm text-blue-400 hover:underline disabled:text-gray-500"
        >
          {state.status === "loading" ? "正在加载模型…" : "刷新列表"}
        </button>
      </div>

      {state.status === "failed" && (
        <p role="alert" className="text-sm text-red-300 mt-1">
          无法加载模型列表：{state.error}。仍保留已保存的模型；请用「测试连接」核对。
        </p>
      )}
      {data && !fromAnthropic && data.error && (
        <p role="status" className="text-sm text-yellow-300 mt-1">
          正在显示内置的当前模型列表。{data.error}
        </p>
      )}
      {valueIsUnlisted && data && (
        <p role="alert" className="text-sm text-yellow-300 mt-1">
          {fromAnthropic
            ? `Anthropic 未为该 API 密钥列出「${value}」。可能已下线或填写有误。请选择列表中的模型，然后测试连接。`
            : `无法与 Anthropic 核对「${value}」。正式使用前请先测试连接。`}
        </p>
      )}

      <p className="text-sm text-gray-400 mt-1">
        {recommended ? `发票识别推荐：${recommended}。` : ""}
        费用取决于模型和发票大小；详见{" "}
        <a
          href={pricingUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-400 hover:underline"
        >
          Anthropic 定价
        </a>
        。
      </p>
    </div>
  );
}
