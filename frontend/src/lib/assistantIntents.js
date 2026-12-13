/**
 * Business-assistant intent catalog (导航 + 只读查询).
 * Matching is keyword-based (zh/en); no LLM required for routing.
 */

/** @typedef {{ id: string, keywords: string[], path: string, titleKey: string, descKey: string, fetch?: string }} AssistantIntent */

/** @type {AssistantIntent[]} */
export const ASSISTANT_INTENTS = [
  {
    id: "buy_list",
    keywords: [
      "缺料",
      "短缺",
      "采购清单",
      "买什么",
      "要买",
      "补货",
      "buy list",
      "shortage",
      "low stock",
      "缺什么",
      "物料短缺",
    ],
    path: "/admin/purchasing?tab=buy-list",
    titleKey: "assistant.intent.buyList.title",
    descKey: "assistant.intent.buyList.desc",
    fetch: "buy_list",
  },
  {
    id: "low_stock",
    keywords: ["低库存", "再订货", "low stock", "reorder"],
    path: "/admin/purchasing?tab=low-stock",
    titleKey: "assistant.intent.lowStock.title",
    descKey: "assistant.intent.lowStock.desc",
    fetch: "low_stock",
  },
  {
    id: "create_po",
    keywords: [
      "新建采购",
      "创建采购",
      "采购订单",
      "下采购单",
      "create po",
      "purchase order",
      "new po",
    ],
    path: "/admin/purchasing?tab=orders&create_po=true",
    titleKey: "assistant.intent.createPo.title",
    descKey: "assistant.intent.createPo.desc",
  },
  {
    id: "production",
    keywords: ["生产", "工单", "排产", "production", "work order", "schedule"],
    path: "/admin/production",
    titleKey: "assistant.intent.production.title",
    descKey: "assistant.intent.production.desc",
  },
  {
    id: "capacity",
    keywords: ["产能", "负荷", "超载", "capacity", "load", "utilization", "利用率"],
    path: "/admin/production?view=capacity",
    titleKey: "assistant.intent.capacity.title",
    descKey: "assistant.intent.capacity.desc",
    fetch: "capacity",
  },
  {
    id: "shipping",
    keywords: ["发货", "出货", "物流", "shipping", "ship", "fulfillment"],
    path: "/admin/shipping",
    titleKey: "assistant.intent.shipping.title",
    descKey: "assistant.intent.shipping.desc",
  },
  {
    id: "orders",
    keywords: ["销售订单", "订单", "sales order", "orders", "客户订单"],
    path: "/admin/orders",
    titleKey: "assistant.intent.orders.title",
    descKey: "assistant.intent.orders.desc",
  },
  {
    id: "quotes",
    keywords: ["报价", "报价单", "quote", "quotes"],
    path: "/admin/quotes",
    titleKey: "assistant.intent.quotes.title",
    descKey: "assistant.intent.quotes.desc",
  },
  {
    id: "customers",
    keywords: ["客户", "customer", "customers"],
    path: "/admin/customers",
    titleKey: "assistant.intent.customers.title",
    descKey: "assistant.intent.customers.desc",
  },
  {
    id: "items",
    keywords: ["物料", "产品", "库存物料", "items", "products", "sku"],
    path: "/admin/items",
    titleKey: "assistant.intent.items.title",
    descKey: "assistant.intent.items.desc",
  },
  {
    id: "bom",
    keywords: ["bom", "物料清单", "清单", "bill of materials"],
    path: "/admin/bom",
    titleKey: "assistant.intent.bom.title",
    descKey: "assistant.intent.bom.desc",
  },
  {
    id: "invoices",
    keywords: ["发票", "应收", "invoice", "invoices", "ar"],
    path: "/admin/invoices",
    titleKey: "assistant.intent.invoices.title",
    descKey: "assistant.intent.invoices.desc",
  },
  {
    id: "scrap",
    keywords: ["报废", "废品", "scrap", "defect"],
    path: "/admin/scrap-reasons",
    titleKey: "assistant.intent.scrap.title",
    descKey: "assistant.intent.scrap.desc",
  },
  {
    id: "command",
    keywords: ["工作台", "今天", "待办", "command", "today", "做什么", "现在"],
    path: "/admin",
    titleKey: "assistant.intent.command.title",
    descKey: "assistant.intent.command.desc",
    fetch: "command",
  },
  {
    id: "integrations_ai",
    keywords: ["配置ai", "ai设置", "集成", "integrations", "ai config", "openai"],
    path: "/admin/integrations",
    titleKey: "assistant.intent.integrationsAi.title",
    descKey: "assistant.intent.integrationsAi.desc",
  },
  {
    id: "dashboard",
    keywords: ["分析", "趋势", "dashboard", "analytics", "kpi"],
    path: "/admin/dashboard",
    titleKey: "assistant.intent.dashboard.title",
    descKey: "assistant.intent.dashboard.desc",
  },
];

/** Quick-start chips shown when the dialog opens. */
export const ASSISTANT_QUICK_CHIPS = [
  "buy_list",
  "create_po",
  "production",
  "capacity",
  "shipping",
  "command",
];

/**
 * Score intents against free-text input. Returns ranked matches.
 * @param {string} raw
 * @returns {AssistantIntent[]}
 */
export function matchAssistantIntents(raw) {
  const q = (raw || "").trim().toLowerCase();
  if (!q) return [];

  const scored = [];
  for (const intent of ASSISTANT_INTENTS) {
    let score = 0;
    for (const kw of intent.keywords) {
      const k = kw.toLowerCase();
      if (q === k) score += 10;
      else if (q.includes(k)) score += 5;
      else if (k.includes(q) && q.length >= 2) score += 2;
    }
    if (score > 0) scored.push({ intent, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 5).map((s) => s.intent);
}

/**
 * Fetch optional summary for an intent using existing APIs.
 * @param {import("../hooks/useApi").default extends Function ? any : any} api
 * @param {string} fetchKey
 */
export async function fetchAssistantInsight(api, fetchKey) {
  if (!fetchKey || !api) return null;
  try {
    if (fetchKey === "buy_list") {
      const data = await api.get("/api/v1/buy-list");
      const s = data?.summary;
      if (!s) return null;
      return {
        kind: "buy_list",
        components_short: s.components_short ?? 0,
        total_estimated_buy_value: s.total_estimated_buy_value ?? 0,
        open_sales_orders_included: s.open_sales_orders_included ?? 0,
        open_production_orders_included: s.open_production_orders_included ?? 0,
      };
    }
    if (fetchKey === "low_stock") {
      const data = await api.get("/api/v1/items/low-stock");
      const items = Array.isArray(data) ? data : data?.items || data?.details || [];
      return { kind: "low_stock", count: items.length };
    }
    if (fetchKey === "capacity") {
      const data = await api.get("/api/v1/scheduling/capacity/load-balance");
      return {
        kind: "capacity",
        overloaded_count: data?.overloaded_count ?? 0,
        total_overload_hours: data?.total_overload_hours ?? 0,
        window_days: data?.window_days ?? 0,
      };
    }
    if (fetchKey === "command") {
      const data = await api.get("/api/v1/command-center/summary");
      return { kind: "command", summary: data };
    }
  } catch (err) {
    console.warn("assistant insight fetch failed:", fetchKey, err);
    return null;
  }
  return null;
}
