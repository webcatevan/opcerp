# 采购：淘宝订单一键录入

> 状态：已实现（Core）  
> 修订：2026-12-17

## 目标

在采购模块「导入」页支持：

1. **截图**：粘贴/上传订单详情图 → 公司 AI（视觉模型）抽字段  
2. **文字**：粘贴订单详情 → 本地规则解析  
3. 匹配供应商 / 物料；无匹配时提示并允许新建  
4. 创建采购单（状态 `ordered`，笔记含淘宝订单号）  
5. 可选「货已到，立即入库」→ 收货并更新库存  

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/v1/purchase-orders/marketplace-import/preview` | `{ text }` → 解析 + 匹配建议 |
| POST | `/api/v1/purchase-orders/marketplace-import/vision-preview` | `{ image_base64, mime_type }` → 大模型识图 + 匹配 |
| POST | `/api/v1/purchase-orders/marketplace-import/commit` | 确认创建；`receive_now` 控制是否收货 |

同一淘宝订单号不可重复录入（查 PO notes `淘宝订单号:`）。

### 识图前提

公司设置已配置 AI，且模型支持视觉，例如：

- 百炼：`qwen-vl-plus` / `qwen-vl-max`  
- Anthropic：Claude 视觉型号  
- Ollama：`llava` 等  

DeepSeek 纯文本模型不适用识图。

## 非目标

- 不对接淘宝开放平台 / 爬虫登录态  
- 不替代 Amazon Business CSV（Pro）  

## UI

`AdminPurchasing` → 导入 tab → `TaobaoImportPanel`
