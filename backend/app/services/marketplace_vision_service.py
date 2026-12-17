"""Extract Taobao/Tmall order fields from a screenshot via company AI (vision)."""
from __future__ import annotations

import base64
import json
import re
from typing import Any, Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.logging_config import get_logger
from app.models.company_settings import CompanySettings
from app.services import openai_compatible_ai as openai_ai

logger = get_logger(__name__)

VISION_SYSTEM = (
    "你是 ERP 采购助手。用户会上传淘宝/天猫/1688 订单详情截图。"
    "只输出一个 JSON 对象，不要 Markdown，不要解释。"
    "字段："
    '{"channel":"taobao|tmall|1688|other",'
    '"shop_name":"店铺名或null",'
    '"product_title":"商品标题",'
    '"spec":"颜色分类/规格或null",'
    '"quantity":数字,'
    '"unit_price":数字或null,'
    '"shipping_cost":数字,'
    '"paid_total":数字或null,'
    '"order_number":"订单编号字符串或null",'
    '"alipay_trade_no":"支付宝交易号或null",'
    '"order_date":"YYYY-MM-DD或null"}'
    "金额单位为人民币元；看不清的字段用 null；不要编造订单号。"
)

VISION_USER = "请从这张订单截图中提取采购所需字段，只返回 JSON。"

_ALLOWED_MIME = frozenset({"image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"})
_MAX_BYTES = 8 * 1024 * 1024  # 8MB decoded


def _settings(db: Session) -> CompanySettings | None:
    return db.query(CompanySettings).order_by(CompanySettings.id.asc()).first()


def _extract_json(content: str) -> Optional[dict]:
    if not content:
        return None
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        data = json.loads(text)
        return data if isinstance(data, dict) else None
    except json.JSONDecodeError:
        m = re.search(r"\{[\s\S]*\}", text)
        if not m:
            return None
        try:
            data = json.loads(m.group(0))
            return data if isinstance(data, dict) else None
        except json.JSONDecodeError:
            return None


def _normalize_b64(image_base64: str) -> tuple[str, bytes]:
    raw = (image_base64 or "").strip()
    if "," in raw and raw.lower().startswith("data:"):
        raw = raw.split(",", 1)[1]
    raw = re.sub(r"\s+", "", raw)
    try:
        blob = base64.b64decode(raw, validate=False)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=422, detail="图片 Base64 无效") from e
    if not blob:
        raise HTTPException(status_code=422, detail="图片为空")
    if len(blob) > _MAX_BYTES:
        raise HTTPException(status_code=422, detail="图片过大（上限 8MB）")
    return raw, blob


def _chat_openai_vision(
    *,
    base_url: str,
    api_key: str,
    model: str,
    mime: str,
    b64: str,
    timeout: float = 90.0,
) -> str:
    url = base_url.rstrip("/") + "/chat/completions"
    data_url = f"data:{mime};base64,{b64}"
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": VISION_SYSTEM},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": VISION_USER},
                    {"type": "image_url", "image_url": {"url": data_url}},
                ],
            },
        ],
        "temperature": 0,
        "max_tokens": 800,
    }
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urlopen(request, timeout=timeout) as response:
        body = json.loads(response.read().decode("utf-8"))
    return body.get("choices", [{}])[0].get("message", {}).get("content", "")


def _chat_anthropic_vision(*, api_key: str, model: str, mime: str, b64: str) -> str:
    import anthropic

    client = anthropic.Anthropic(api_key=api_key)
    msg = client.messages.create(
        model=model or "claude-sonnet-4-20250514",
        max_tokens=800,
        temperature=0,
        system=VISION_SYSTEM,
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": mime if mime != "image/jpg" else "image/jpeg",
                            "data": b64,
                        },
                    },
                    {"type": "text", "text": VISION_USER},
                ],
            }
        ],
    )
    parts = []
    for block in msg.content:
        text = getattr(block, "text", None)
        if text:
            parts.append(text)
    return "\n".join(parts)


def _chat_ollama_vision(*, base_url: str, model: str, b64: str) -> str:
    root = (base_url or "http://127.0.0.1:11434").rstrip("/")
    url = root + "/api/chat"
    payload = {
        "model": model or "llava",
        "stream": False,
        "options": {"temperature": 0},
        "messages": [
            {"role": "system", "content": VISION_SYSTEM},
            {"role": "user", "content": VISION_USER, "images": [b64]},
        ],
    }
    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urlopen(request, timeout=120) as response:
        body = json.loads(response.read().decode("utf-8"))
    return body.get("message", {}).get("content", "")


def extract_order_fields_from_image(
    db: Session,
    *,
    image_base64: str,
    mime_type: str = "image/png",
) -> dict[str, Any]:
    """Call company-configured vision LLM; return normalized field dict."""
    mime = (mime_type or "image/png").lower().strip()
    if mime == "image/jpg":
        mime = "image/jpeg"
    if mime not in _ALLOWED_MIME:
        raise HTTPException(status_code=422, detail=f"不支持的图片类型: {mime}")

    b64, _blob = _normalize_b64(image_base64)
    s = _settings(db)
    if not s or not s.ai_provider:
        raise HTTPException(
            status_code=400,
            detail="未配置 AI：请在公司设置中配置支持识图的模型（如百炼 qwen-vl-plus）",
        )
    if s.external_ai_blocked and s.ai_provider != "ollama":
        raise HTTPException(status_code=403, detail="已禁止外网 AI，仅可用本地 Ollama 识图模型")

    try:
        if s.ai_provider == "anthropic":
            if not s.ai_api_key:
                raise HTTPException(status_code=400, detail="未配置 AI API Key")
            content = _chat_anthropic_vision(
                api_key=s.ai_api_key,
                model=s.ai_anthropic_model or "claude-sonnet-4-20250514",
                mime=mime,
                b64=b64,
            )
        elif s.ai_provider == "ollama":
            content = _chat_ollama_vision(
                base_url=s.ai_ollama_url or "http://127.0.0.1:11434",
                model=s.ai_ollama_model or "llava",
                b64=b64,
            )
        elif s.ai_provider in openai_ai.OPENAI_COMPATIBLE_PROVIDER_IDS:
            if not s.ai_api_key:
                raise HTTPException(status_code=400, detail="未配置 AI API Key")
            base = openai_ai.resolve_base_url(s.ai_provider, s.ai_openai_base_url)
            model = openai_ai.resolve_model(s.ai_provider, s.ai_openai_model)
            if not model:
                raise HTTPException(
                    status_code=400,
                    detail="未设置模型名。识图请使用视觉模型，例如百炼 qwen-vl-plus",
                )
            content = _chat_openai_vision(
                base_url=base,
                api_key=s.ai_api_key,
                model=model,
                mime=mime,
                b64=b64,
            )
        else:
            raise HTTPException(status_code=400, detail=f"未知 AI 提供商: {s.ai_provider}")
    except HTTPException:
        raise
    except HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")[:300]
        logger.warning("marketplace vision HTTP %s: %s", exc.code, detail)
        raise HTTPException(
            status_code=502,
            detail=(
                f"识图模型调用失败 ({exc.code})。请确认公司设置中的模型支持视觉"
                f"（如 qwen-vl-plus），且 Key 有效。{detail[:120]}"
            ),
        ) from exc
    except URLError as exc:
        logger.warning("marketplace vision unreachable: %s", exc.reason)
        raise HTTPException(status_code=502, detail="无法连接 AI 服务") from exc
    except Exception as exc:  # noqa: BLE001
        logger.warning("marketplace vision failed: %s", exc)
        raise HTTPException(status_code=502, detail=f"识图失败: {exc}") from exc

    parsed = _extract_json(content)
    if not parsed:
        raise HTTPException(
            status_code=502,
            detail="模型未返回有效 JSON，请换更清晰截图或更换视觉模型后重试",
        )

    # Normalize keys
    out = {
        "channel": (parsed.get("channel") or "taobao"),
        "shop_name": parsed.get("shop_name") or None,
        "product_title": parsed.get("product_title") or None,
        "spec": parsed.get("spec") or None,
        "quantity": parsed.get("quantity") if parsed.get("quantity") is not None else 1,
        "unit_price": parsed.get("unit_price"),
        "shipping_cost": parsed.get("shipping_cost") if parsed.get("shipping_cost") is not None else 0,
        "paid_total": parsed.get("paid_total"),
        "order_number": str(parsed["order_number"]) if parsed.get("order_number") else None,
        "alipay_trade_no": str(parsed["alipay_trade_no"]) if parsed.get("alipay_trade_no") else None,
        "order_date": parsed.get("order_date") or None,
    }
    if not out["product_title"] and not out["order_number"]:
        raise HTTPException(
            status_code=422,
            detail="未能从图片识别出商品标题或订单编号，请换清晰的订单详情截图",
        )
    return out


def fields_to_synthetic_text(fields: dict[str, Any]) -> str:
    """Build paste-like text so regex preview/commit paths stay usable."""
    lines = [
        "交易快照",
        "买家已付款",
        fields.get("shop_name") or "",
        fields.get("product_title") or "",
    ]
    if fields.get("spec"):
        lines.append(f"颜色分类:{fields['spec']}")
    if fields.get("unit_price") is not None:
        lines.append(f"¥{fields['unit_price']}")
    qty = fields.get("quantity") or 1
    lines.append(f"×{qty}")
    ship = fields.get("shipping_cost") or 0
    lines.append(f"运费: ¥{ship}")
    if fields.get("paid_total") is not None:
        lines.append(f"实付款：¥{fields['paid_total']}")
    if fields.get("order_number"):
        lines.append(f"订单编号：{fields['order_number']}")
    if fields.get("alipay_trade_no"):
        lines.append(f"支付宝交易号：{fields['alipay_trade_no']}")
    if fields.get("order_date"):
        lines.append(f"创建时间：{fields['order_date']} 00:00:00")
    return "\n".join(ln for ln in lines if ln is not None)
