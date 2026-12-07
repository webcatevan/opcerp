"""OpenAI-compatible chat providers used by AI settings (DeepSeek / 百炼 / 火山).

These providers share the same /chat/completions shape. Defaults stay here so
the settings API and the admin UI agree on base URL and model.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


@dataclass(frozen=True)
class OpenAICompatibleProvider:
    id: str
    label: str
    default_base_url: str
    default_model: str
    docs_url: str
    key_hint: str
    model_hint: str


PROVIDERS: dict[str, OpenAICompatibleProvider] = {
    "deepseek": OpenAICompatibleProvider(
        id="deepseek",
        label="DeepSeek",
        default_base_url="https://api.deepseek.com/v1",
        default_model="deepseek-chat",
        docs_url="https://platform.deepseek.com/api_keys",
        key_hint="在 platform.deepseek.com 创建 API Key",
        model_hint="常用：deepseek-chat、deepseek-reasoner",
    ),
    "bailian": OpenAICompatibleProvider(
        id="bailian",
        label="阿里云百炼",
        default_base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
        default_model="qwen-plus",
        docs_url="https://bailian.console.aliyun.com/",
        key_hint="在阿里云百炼控制台创建 API Key（DashScope）",
        model_hint="常用：qwen-plus、qwen-turbo、qwen-max",
    ),
    "volcano": OpenAICompatibleProvider(
        id="volcano",
        label="火山引擎",
        default_base_url="https://ark.cn-beijing.volces.com/api/v3",
        default_model="",
        docs_url="https://console.volcengine.com/ark",
        key_hint="在火山方舟控制台创建 API Key，模型填推理接入点 ID（如 ep-xxxx）",
        model_hint="填写方舟推理接入点 ID，例如 ep-2024xxxx",
    ),
}

CLOUD_PROVIDERS = frozenset({"anthropic", *PROVIDERS.keys()})
OPENAI_COMPATIBLE_PROVIDER_IDS = frozenset(PROVIDERS.keys())


def get_provider(provider_id: Optional[str]) -> Optional[OpenAICompatibleProvider]:
    if not provider_id:
        return None
    return PROVIDERS.get(provider_id)


def resolve_base_url(provider_id: str, override: Optional[str]) -> str:
    provider = PROVIDERS[provider_id]
    raw = (override or "").strip().rstrip("/")
    return raw or provider.default_base_url


def resolve_model(provider_id: str, override: Optional[str]) -> str:
    provider = PROVIDERS[provider_id]
    raw = (override or "").strip()
    return raw or provider.default_model


def provider_catalog() -> list[dict]:
    return [
        {
            "id": p.id,
            "label": p.label,
            "default_base_url": p.default_base_url,
            "default_model": p.default_model,
            "docs_url": p.docs_url,
            "key_hint": p.key_hint,
            "model_hint": p.model_hint,
        }
        for p in PROVIDERS.values()
    ]


def test_chat_completion(
    *,
    base_url: str,
    api_key: str,
    model: str,
    timeout: float = 20.0,
) -> tuple[bool, str]:
    """Send a one-token chat completion to verify key + model + endpoint."""
    if not api_key:
        return False, "未设置 API 密钥"
    if not model:
        return False, "未设置模型名称"
    if not base_url.startswith(("http://", "https://")):
        return False, "接口地址必须以 http:// 或 https:// 开头"

    url = base_url.rstrip("/") + "/chat/completions"
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": "ping"}],
        "max_tokens": 1,
        "temperature": 0,
    }
    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=timeout) as response:
            body = response.read().decode("utf-8", errors="replace")
            if response.status >= 400:
                return False, f"接口返回 {response.status}: {body[:240]}"
            return True, f"连接成功（模型 {model}）"
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:240]
        return False, f"接口返回 {exc.code}: {detail or exc.reason}"
    except URLError as exc:
        return False, f"无法连接接口：{exc.reason}"
    except Exception as exc:  # noqa: BLE001 — surface any network/SSL failure to the admin UI
        return False, f"测试失败：{exc}"
