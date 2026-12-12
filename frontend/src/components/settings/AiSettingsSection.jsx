/**
 * AiSettingsSection - AI provider configuration.
 * Supports Anthropic, Ollama, and OpenAI-compatible Chinese providers
 * (DeepSeek / 阿里云百炼 / 火山引擎).
 */
import { useState, useEffect, useMemo } from "react";
import { API_URL } from "../../config/api";
import { useToast } from "../Toast";
import AnthropicModelSelect from "./AnthropicModelSelect";
import { useI18n } from "../../hooks/useI18n";

const OPENAI_COMPATIBLE_IDS = new Set(["deepseek", "bailian", "volcano"]);

// Keep a local catalog so the key/URL/model form still renders if the API
// response is slow or missing openai_compatible_providers.
const OPENAI_PROVIDER_FALLBACKS = {
  deepseek: {
    id: "deepseek",
    labelKey: "integrations.ai.providerLabel.deepseek",
    default_base_url: "https://api.deepseek.com/v1",
    default_model: "deepseek-chat",
    docs_url: "https://platform.deepseek.com/api_keys",
    keyHintKey: "integrations.ai.providerHint.deepseek",
    modelHintKey: "integrations.ai.providerHint.deepseekModel",
  },
  bailian: {
    id: "bailian",
    labelKey: "integrations.ai.providerLabel.bailian",
    default_base_url: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    default_model: "qwen-plus",
    docs_url: "https://bailian.console.aliyun.com/",
    keyHintKey: "integrations.ai.providerHint.bailian",
    modelHintKey: "integrations.ai.providerHint.bailianModel",
  },
  volcano: {
    id: "volcano",
    labelKey: "integrations.ai.providerLabel.volcano",
    default_base_url: "https://ark.cn-beijing.volces.com/api/v3",
    default_model: "",
    docs_url: "https://console.volcengine.com/ark",
    keyHintKey: "integrations.ai.providerHint.volcano",
    modelHintKey: "integrations.ai.providerHint.volcanoModel",
  },
};

function formFromSettings(data) {
  const provider = data.ai_provider || "";
  const fallback = OPENAI_PROVIDER_FALLBACKS[provider];
  return {
    ai_provider: provider,
    ai_api_key: "",
    ai_ollama_url: data.ai_ollama_url || "http://localhost:11434",
    ai_ollama_model: data.ai_ollama_model || "llama3.2",
    ai_anthropic_model: data.ai_anthropic_model || "",
    ai_openai_base_url:
      data.ai_openai_base_url || fallback?.default_base_url || "",
    ai_openai_model: data.ai_openai_model || fallback?.default_model || "",
    external_ai_blocked: data.external_ai_blocked || false,
  };
}

export default function AiSettingsSection() {
  const toast = useToast();
  const { t } = useI18n();
  const [aiSettings, setAiSettings] = useState(null);
  const [aiForm, setAiForm] = useState({
    ai_provider: "",
    ai_api_key: "",
    ai_ollama_url: "http://localhost:11434",
    ai_ollama_model: "llama3.2",
    ai_anthropic_model: "",
    ai_openai_base_url: "",
    ai_openai_model: "",
    external_ai_blocked: false,
  });
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [startingOllama, setStartingOllama] = useState(false);
  const [anthropicStatus, setAnthropicStatus] = useState({ installed: false, version: null, loading: true });
  const [installingAnthropic, setInstallingAnthropic] = useState(false);

  const openaiProviders = aiSettings?.openai_compatible_providers || [];
  const selectedOpenAI = useMemo(() => {
    const fromApi = openaiProviders.find((p) => p.id === aiForm.ai_provider);
    return fromApi || OPENAI_PROVIDER_FALLBACKS[aiForm.ai_provider] || null;
  }, [openaiProviders, aiForm.ai_provider]);
  const isOpenAICompatible = OPENAI_COMPATIBLE_IDS.has(aiForm.ai_provider);

  useEffect(() => {
    fetchAiSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (aiForm.ai_provider === "anthropic") {
      setAnthropicStatus((prev) => ({ ...prev, loading: true }));
      checkAnthropicStatus();
    } else {
      setAnthropicStatus((prev) => ({ ...prev, loading: false }));
    }
  }, [aiForm.ai_provider]);

  const fetchAiSettings = async () => {
    try {
      const response = await fetch(`${API_URL}/api/v1/settings/ai`, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        setAiSettings(data);
        setAiForm(formFromSettings(data));
        // Only check Anthropic package status if relevant (anthropic selected or no provider)
        if (data.ai_provider === "anthropic" || !data.ai_provider) {
          checkAnthropicStatus();
        } else {
          // Not using Anthropic, so mark loading as done
          setAnthropicStatus((prev) => ({ ...prev, loading: false }));
        }
      } else {
        const errData = await response.json().catch(() => ({}));
        toast.error(errData.detail || t("integrations.ai.toast.loadFailed", { status: response.status }));
        setAnthropicStatus((prev) => ({ ...prev, loading: false }));
      }
    } catch (error) {
      console.error("Failed to fetch AI settings:", error);
      setAnthropicStatus((prev) => ({ ...prev, loading: false }));
    }
  };

  const checkAnthropicStatus = async () => {
    try {
      const response = await fetch(`${API_URL}/api/v1/settings/ai/anthropic-status`, {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setAnthropicStatus({ ...data, loading: false });
      } else {
        setAnthropicStatus((prev) => ({ ...prev, loading: false }));
      }
    } catch (error) {
      console.error("Failed to check anthropic status:", error);
      setAnthropicStatus((prev) => ({ ...prev, loading: false }));
    }
  };

  const handleInstallAnthropic = async () => {
    setInstallingAnthropic(true);
    try {
      const response = await fetch(`${API_URL}/api/v1/settings/ai/install-anthropic`, {
        method: "POST",
        credentials: "include",
      });

      const data = await response.json();
      if (response.ok && data.success) {
        toast.success(data.message);
        // Recheck status
        await checkAnthropicStatus();
      } else {
        toast.error(data.message || t("integrations.ai.toast.installFailed"));
      }
    } catch (error) {
      toast.error(t("integrations.ai.toast.installFailedDetail", { error: error.message }));
    } finally {
      setInstallingAnthropic(false);
    }
  };

  const handleAiFormChange = (e) => {
    const { name, value } = e.target;
    if (name === "ai_provider") {
      const catalog =
        (aiSettings?.openai_compatible_providers || []).find((p) => p.id === value) ||
        OPENAI_PROVIDER_FALLBACKS[value];
      setAiForm((prev) => ({
        ...prev,
        ai_provider: value,
        ai_openai_base_url: catalog?.default_base_url || "",
        ai_openai_model: catalog?.default_model || "",
      }));
      return;
    }
    setAiForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveAiSettings = async () => {
    if (isOpenAICompatible) {
      if (!aiForm.ai_openai_base_url.trim()) {
        toast.error(t("integrations.ai.toast.needBaseUrl"));
        return;
      }
      if (!aiForm.ai_openai_model.trim() && aiForm.ai_provider === "volcano") {
        toast.error(t("integrations.ai.toast.needVolcanoModel"));
        return;
      }
      if (!aiSettings?.ai_api_key_set && !aiForm.ai_api_key.trim()) {
        toast.error(t("integrations.ai.toast.needApiKey"));
        return;
      }
    }
    setSavingAi(true);
    try {
      const fallback = OPENAI_PROVIDER_FALLBACKS[aiForm.ai_provider];
      const payload = {
        ai_provider: aiForm.ai_provider || null,
        ai_ollama_url: aiForm.ai_ollama_url || null,
        ai_ollama_model: aiForm.ai_ollama_model || null,
        ai_anthropic_model: aiForm.ai_anthropic_model || null,
        // Always persist connection settings for OpenAI-compatible providers.
        ai_openai_base_url: isOpenAICompatible
          ? aiForm.ai_openai_base_url.trim() || fallback?.default_base_url || null
          : aiForm.ai_openai_base_url || null,
        ai_openai_model: isOpenAICompatible
          ? aiForm.ai_openai_model.trim() || fallback?.default_model || null
          : aiForm.ai_openai_model || null,
      };
      if (aiForm.ai_api_key.trim()) {
        payload.ai_api_key = aiForm.ai_api_key.trim();
      }

      const response = await fetch(`${API_URL}/api/v1/settings/ai`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        const data = await response.json();
        setAiSettings(data);
        setAiForm(formFromSettings(data));
        window.dispatchEvent(new Event("filaops-ai-settings-changed"));
        toast.success(t("integrations.ai.toast.saved"));
      } else {
        const errData = await response.json();
        toast.error(errData.detail || t("integrations.ai.toast.saveFailed"));
      }
    } catch (error) {
      toast.error(t("integrations.ai.toast.saveFailedDetail", { error: error.message }));
    } finally {
      setSavingAi(false);
    }
  };

  const handleTestAiConnection = async () => {
    const needsSavedKey =
      (aiForm.ai_provider === "anthropic" || isOpenAICompatible) && aiForm.ai_api_key;
    if (needsSavedKey) {
      toast.error(t("integrations.ai.toast.saveKeyFirst"));
      return;
    }
    setTestingAi(true);
    try {
      let body;
      if (aiForm.ai_provider === "anthropic" && aiForm.ai_anthropic_model) {
        body = JSON.stringify({ ai_anthropic_model: aiForm.ai_anthropic_model });
      } else if (isOpenAICompatible) {
        body = JSON.stringify({
          ai_openai_base_url: aiForm.ai_openai_base_url || null,
          ai_openai_model: aiForm.ai_openai_model || null,
        });
      }
      const response = await fetch(`${API_URL}/api/v1/settings/ai/test`, {
        method: "POST",
        credentials: "include",
        ...(body && { headers: { "Content-Type": "application/json" }, body }),
      });

      const data = await response.json();
      if (response.ok && data.success) {
        toast.success(data.message || t("integrations.ai.toast.connected"));
      } else {
        toast.error(data.message || t("integrations.ai.toast.connectFailed"));
      }
    } catch (error) {
      toast.error(t("integrations.ai.toast.testFailed", { error: error.message }));
    } finally {
      setTestingAi(false);
    }
  };

  const handleClearAiSettings = async () => {
    if (!confirm(t("integrations.ai.confirm.clear"))) return;

    setSavingAi(true);
    try {
      const response = await fetch(`${API_URL}/api/v1/settings/ai`, {
        method: "PATCH",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ai_provider: null,
          ai_api_key: "",
        }),
      });

      if (response.ok) {
        await fetchAiSettings();
        window.dispatchEvent(new Event("filaops-ai-settings-changed"));
        toast.success(t("integrations.ai.toast.cleared"));
      } else {
        const errData = await response.json();
        toast.error(errData.detail || t("integrations.ai.toast.clearFailed"));
      }
    } catch (error) {
      toast.error(t("integrations.ai.toast.clearFailedDetail", { error: error.message }));
    } finally {
      setSavingAi(false);
    }
  };

  const handleStartOllama = async () => {
    setStartingOllama(true);
    try {
      const response = await fetch(`${API_URL}/api/v1/settings/ai/start-ollama`, {
        method: "POST",
        credentials: "include",
      });

      const data = await response.json();
      if (response.ok && data.success) {
        toast.success(data.message || t("integrations.ai.toast.ollamaStarted"));
      } else {
        toast.error(data.message || t("integrations.ai.toast.ollamaStartFailed"));
      }
    } catch (error) {
      toast.error(t("integrations.ai.toast.ollamaStartFailedDetail", { error: error.message }));
    } finally {
      setStartingOllama(false);
    }
  };

  return (
    <div className="bg-gray-800 rounded-lg p-6" data-zh-skip>
      <h2 className="text-xl font-semibold text-white mb-4">
        {t("integrations.ai.configTitle")}
      </h2>
      <p className="text-sm text-gray-400 mb-4">
        {t("integrations.ai.configIntro")}
      </p>

      {/* Block External AI Toggle */}
      <div className={`mb-6 p-4 rounded-lg border-2 ${aiForm.external_ai_blocked ? 'border-green-600 bg-green-900/20' : 'border-gray-600 bg-gray-700/50'}`}>
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <svg className={`w-5 h-5 ${aiForm.external_ai_blocked ? 'text-green-400' : 'text-gray-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              <h3 className="text-white font-bold">{t("integrations.ai.blockExternal")}</h3>
            </div>
            <p className="text-gray-400 text-sm mt-1">
              {aiForm.external_ai_blocked
                ? t("integrations.ai.blockOn")
                : t("integrations.ai.blockOff")}
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const newValue = !aiForm.external_ai_blocked;
              setSavingAi(true);
              try {
                const response = await fetch(`${API_URL}/api/v1/settings/ai`, {
                  method: "PATCH",
                  credentials: "include",
                  headers: {
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({ external_ai_blocked: newValue }),
                });
                if (response.ok) {
                  const data = await response.json();
                  setAiSettings(data);
                  setAiForm((prev) => ({
                    ...prev,
                    external_ai_blocked: data.external_ai_blocked,
                    ai_provider: data.ai_provider || "",
                  }));
                  toast.success(newValue ? t("integrations.ai.toast.blocked") : t("integrations.ai.toast.unblocked"));
                } else {
                  const errData = await response.json();
                  toast.error(errData.detail || t("integrations.ai.toast.updateFailed"));
                }
              } catch (error) {
                toast.error(t("integrations.ai.toast.updateFailedDetail", { error: error.message }));
              } finally {
                setSavingAi(false);
              }
            }}
            disabled={savingAi}
            className={`ml-4 relative inline-flex h-8 w-14 items-center rounded-full transition-colors ${
              aiForm.external_ai_blocked ? 'bg-green-600' : 'bg-gray-600'
            } ${savingAi ? 'opacity-50' : ''}`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${
                aiForm.external_ai_blocked ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Status indicator */}
      {aiSettings && (
        <div className="mb-4 p-3 rounded-lg bg-gray-700">
          <div className="flex items-center gap-2">
            <span
              className={`w-3 h-3 rounded-full ${
                aiSettings.ai_status === "configured"
                  ? "bg-green-500"
                  : aiSettings.ai_status === "error"
                  ? "bg-red-500"
                  : "bg-yellow-500"
              }`}
            />
            <span className="text-white font-medium">
              {aiSettings.ai_status === "configured"
                ? t("integrations.ai.status.configured")
                : aiSettings.ai_status === "error"
                ? t("integrations.ai.status.error")
                : t("integrations.ai.status.notConfigured")}
            </span>
          </div>
          {aiSettings.ai_status_message && (
            <p className="text-sm text-gray-400 mt-1 ml-5">
              {aiSettings.ai_status_message}
            </p>
          )}
          {aiSettings.ai_api_key_masked && (
            <p className="text-sm text-gray-400 mt-1 ml-5">
              {t("integrations.ai.apiKeyMasked", { masked: aiSettings.ai_api_key_masked })}
            </p>
          )}
        </div>
      )}

      <div className="space-y-4">
        {/* Provider Selection */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-1">
            {t("integrations.ai.provider")}
          </label>
          <select
            name="ai_provider"
            value={aiForm.ai_provider}
            onChange={handleAiFormChange}
            className="w-full md:w-80 bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
          >
            <option value="">{t("integrations.ai.provider.off")}</option>
            <option value="anthropic" disabled={aiForm.external_ai_blocked}>
              Anthropic Claude {aiForm.external_ai_blocked && t("integrations.ai.provider.blocked")}
            </option>
            <option value="deepseek" disabled={aiForm.external_ai_blocked}>
              {t("integrations.ai.providerLabel.deepseek")} {aiForm.external_ai_blocked && t("integrations.ai.provider.blocked")}
            </option>
            <option value="bailian" disabled={aiForm.external_ai_blocked}>
              {t("integrations.ai.providerLabel.bailian")} {aiForm.external_ai_blocked && t("integrations.ai.provider.blocked")}
            </option>
            <option value="volcano" disabled={aiForm.external_ai_blocked}>
              {t("integrations.ai.providerLabel.volcano")} {aiForm.external_ai_blocked && t("integrations.ai.provider.blocked")}
            </option>
            <option value="ollama">{t("integrations.ai.provider.ollama")}</option>
          </select>
        </div>

        {/* Anthropic Settings */}
        {aiForm.ai_provider === "anthropic" && (
          <div className="pl-4 border-l-2 border-blue-600 space-y-4">
            <div className="p-3 bg-gray-700 rounded-lg border-l-4 border-yellow-500">
              <p className="text-sm text-yellow-300 font-medium mb-1">
                {t("integrations.ai.privacyTitle")}
              </p>
              <p className="text-sm text-gray-300">
                {t("integrations.ai.anthropicPrivacy")}
              </p>
              <p className="text-sm text-gray-400 mt-2">
                {t("integrations.ai.anthropicCompliance")}
              </p>
              <p className="text-sm text-gray-400 mt-2">
                {t("integrations.ai.anthropicPricing")}{" "}
                <a
                  href="https://platform.claude.com/docs/en/about-claude/pricing"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:underline"
                >
                  {t("integrations.ai.viewPricing")}
                </a>
              </p>
            </div>

            {/* Package Installation Check */}
            {anthropicStatus.loading && (
              <div className="p-3 bg-gray-700 rounded-lg text-gray-300 text-sm">
                {t("integrations.ai.checkingPackage")}
              </div>
            )}
            {!anthropicStatus.loading && !anthropicStatus.installed && (
              <div className="p-3 bg-red-900/30 border border-red-600 rounded-lg">
                <p className="text-sm text-red-300 font-medium mb-2">
                  {t("integrations.ai.packageMissing")}
                </p>
                <p className="text-sm text-gray-300 mb-3">
                  {t("integrations.ai.packageMissingHint")}
                </p>
                <button
                  type="button"
                  onClick={handleInstallAnthropic}
                  disabled={installingAnthropic}
                  className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
                >
                  {installingAnthropic ? (
                    <>
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      {t("integrations.ai.installing")}
                    </>
                  ) : (
                    t("integrations.ai.installPackage")
                  )}
                </button>
              </div>
            )}

            {anthropicStatus.installed && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    {t("integrations.ai.apiKey")}
                  </label>
                  <input
                    type="password"
                    name="ai_api_key"
                    value={aiForm.ai_api_key}
                    onChange={handleAiFormChange}
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                    placeholder={
                      aiSettings?.ai_api_key_set
                        ? t("integrations.ai.apiKeySetPlaceholder")
                        : "sk-ant-..."
                    }
                  />
                  <p className="text-sm text-gray-400 mt-1">
                    {t("integrations.ai.getKeyFrom")}
                    <a
                      href="https://console.anthropic.com/account/keys"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline"
                    >
                      console.anthropic.com
                    </a>
                    {t("integrations.ai.getKeyFromAfter")}
                  </p>
                </div>
                <AnthropicModelSelect
                  value={aiForm.ai_anthropic_model}
                  savedModel={aiSettings?.ai_anthropic_model}
                  onChange={handleAiFormChange}
                  apiKeyMasked={aiSettings?.ai_api_key_masked || ""}
                />
              </>
            )}
          </div>
        )}

        {/* OpenAI-compatible Chinese providers — always show when selected */}
        {isOpenAICompatible && (
          <div className="pl-4 border-l-2 border-cyan-600 space-y-4">
            <div className="p-3 bg-gray-700 rounded-lg border-l-4 border-cyan-500">
              <p className="text-sm text-cyan-300 font-medium mb-1">
                {(selectedOpenAI?.label) || (selectedOpenAI?.labelKey ? t(selectedOpenAI.labelKey) : aiForm.ai_provider)}
              </p>
              <p className="text-sm text-gray-300">
                {t("integrations.ai.openaiCompatIntro")}
              </p>
              {selectedOpenAI && (
                <p className="text-sm text-gray-400 mt-2">
                  {(selectedOpenAI.key_hint) || (selectedOpenAI.keyHintKey ? t(selectedOpenAI.keyHintKey) : "")}{t("integrations.ai.docsConsole")}
                  <a
                    href={selectedOpenAI.docs_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-400 hover:underline"
                  >
                    {selectedOpenAI.docs_url}
                  </a>
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                {t("integrations.ai.apiKey")}
              </label>
              <input
                type="password"
                name="ai_api_key"
                value={aiForm.ai_api_key}
                onChange={handleAiFormChange}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                placeholder={
                  aiSettings?.ai_api_key_set
                    ? t("integrations.ai.apiKeyKeepPlaceholder")
                    : "sk-..."
                }
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                {t("integrations.ai.baseUrl")}
              </label>
              <input
                type="text"
                name="ai_openai_base_url"
                value={aiForm.ai_openai_base_url}
                onChange={handleAiFormChange}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                placeholder={selectedOpenAI?.default_base_url || "https://..."}
              />
              {selectedOpenAI?.default_base_url && (
                <p className="text-sm text-gray-400 mt-1">
                  {t("integrations.ai.defaultUrl", { url: selectedOpenAI.default_base_url })}
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                {t("integrations.ai.model")}
              </label>
              <input
                type="text"
                name="ai_openai_model"
                value={aiForm.ai_openai_model}
                onChange={handleAiFormChange}
                className="w-full md:w-96 bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                placeholder={selectedOpenAI?.default_model || t("integrations.ai.modelOrEndpoint")}
              />
              <p className="text-sm text-gray-400 mt-1">
                {(selectedOpenAI?.model_hint) || (selectedOpenAI?.modelHintKey ? t(selectedOpenAI.modelHintKey) : t("integrations.ai.persistHint"))}
              </p>
            </div>
          </div>
        )}

        {/* Ollama Settings */}
        {aiForm.ai_provider === "ollama" && (
          <div className="pl-4 border-l-2 border-green-600 space-y-4">
            <div className="p-3 bg-gray-700 rounded-lg border-l-4 border-green-500">
              <p className="text-sm text-green-300 font-medium mb-1">
                {t("integrations.ai.ollamaPrivacyTitle")}
              </p>
              <p className="text-sm text-gray-300">
                {t("integrations.ai.ollamaPrivacy")}
              </p>
              <p className="text-sm text-gray-400 mt-2">
                {t("integrations.ai.ollamaDownloadHint")}
              </p>
              <p className="text-sm text-gray-400 mt-2">
                {t("integrations.ai.ollamaInstallBefore")}
                <a
                  href="https://ollama.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-green-400 hover:underline"
                >
                  {t("integrations.ai.ollamaDownload")}
                </a>
                {t("integrations.ai.ollamaInstallAfter")}
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                {t("integrations.ai.ollamaUrl")}
              </label>
              <input
                type="text"
                name="ai_ollama_url"
                value={aiForm.ai_ollama_url}
                onChange={handleAiFormChange}
                className="w-full md:w-96 bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                placeholder="http://localhost:11434"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                {t("integrations.ai.ollamaModel")}
              </label>
              <input
                type="text"
                name="ai_ollama_model"
                value={aiForm.ai_ollama_model}
                onChange={handleAiFormChange}
                className="w-full md:w-64 bg-gray-700 border border-gray-600 rounded-lg px-4 py-2 text-white"
                placeholder="llama3.2"
              />
              <p className="text-sm text-gray-400 mt-1">
                {t("integrations.ai.ollamaModelsHint")}
              </p>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={handleSaveAiSettings}
            disabled={savingAi}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors"
          >
            {savingAi ? t("integrations.ai.saving") : t("integrations.ai.save")}
          </button>
          {aiForm.ai_provider && (
            <button
              type="button"
              onClick={handleTestAiConnection}
              disabled={testingAi || savingAi}
              className="bg-green-600 hover:bg-green-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors"
            >
              {testingAi ? t("integrations.ai.testing") : t("integrations.ai.test")}
            </button>
          )}
          {aiForm.ai_provider === "ollama" && (
            <button
              type="button"
              onClick={handleStartOllama}
              disabled={startingOllama || savingAi}
              className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors"
            >
              {startingOllama ? t("integrations.ai.starting") : t("integrations.ai.startOllama")}
            </button>
          )}
          {aiSettings?.ai_provider && (
            <button
              type="button"
              onClick={handleClearAiSettings}
              disabled={savingAi}
              className="bg-red-600 hover:bg-red-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors"
            >
              {t("integrations.ai.disable")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
