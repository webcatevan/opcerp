/**
 * Sidebar, breadcrumb, and top-bar labels.
 * English stays the source string. zh-CN / zh-TW replace those strings
 * when the company locale is Chinese. Anything missing stays in English.
 */

const zhCN = {
  SALES: "销售",
  MONEY: "财务",
  OPERATIONS: "生产",
  INVENTORY: "库存",
  PURCHASING: "采购",
  "B2B PORTAL": "客户门户",
  QUALITY: "质量",
  ADMIN: "管理",
  "Command Center": "智能工作台",
  "Intelligent Workbench": "智能工作台",
  Analytics: "分析",
  "Advanced Analytics": "高级分析",
  Customers: "客户",
  Quotes: "报价",
  Orders: "订单",
  Shipping: "发货",
  Messages: "消息",
  Invoices: "发票",
  Payments: "收款",
  Accounting: "会计",
  Production: "生产",
  "Work Centers & Routings": "工作中心与工艺",
  Printers: "打印机",
  "Equipment Ledger": "设备台账",
  "Material Spools": "耗材线轴",
  "Intake Studio": "接单工作室",
  "Intake Batch": "批量接单",
  "Print Batches": "打印批次",
  Items: "物料",
  "Bill of Materials": "物料清单",
  Locations: "库位",
  Transactions: "库存流水",
  "Cycle Count": "循环盘点",
  Purchasing: "采购",
  "Import Materials": "导入物料",
  "Access Requests": "准入申请",
  Catalogs: "产品目录",
  "Price Levels": "价格等级",
  "Quality Dashboard": "质量看板",
  "Quality Plans": "质量计划",
  "Material Traceability": "物料追溯",
  "Team Members": "团队成员",
  "Security Audit": "安全审计",
  Settings: "设置",
  "System Parameters": "系统参数",
  Integrations: "集成",
  License: "许可证",
  "Import Orders": "导入订单",
  "Scrap Reasons": "报废原因",
  Dashboard: "首页",
  Materials: "物料",
  Inventory: "库存",
  Quality: "质量",
  Logout: "退出",
  "Portal Admin": "门户管理",
  "Opening...": "正在打开…",
  "Buyer Portal": "买家门户",
  "Powered by FilaOps": "由 FilaOps 驱动",
  "Go to Command Center": "前往智能工作台",
  "Go to Intelligent Workbench": "前往智能工作台",
  "Close navigation menu": "关闭菜单",
  "Open B2B Portal Admin": "打开客户门户管理",
  "Open the buyer-facing portal": "打开买家门户",
};

const zhTW = {
  ...zhCN,
  SALES: "銷售",
  MONEY: "財務",
  OPERATIONS: "生產",
  INVENTORY: "庫存",
  PURCHASING: "採購",
  "B2B PORTAL": "客戶門戶",
  QUALITY: "品質",
  ADMIN: "管理",
  "Command Center": "智能工作台",
  "Intelligent Workbench": "智能工作台",
  Analytics: "分析",
  "Advanced Analytics": "進階分析",
  Customers: "客戶",
  Quotes: "報價",
  Orders: "訂單",
  Shipping: "出貨",
  Messages: "訊息",
  Invoices: "發票",
  Payments: "收款",
  Accounting: "會計",
  Production: "生產",
  "Work Centers & Routings": "工作中心與工藝",
  Printers: "印表機",
  "Material Spools": "耗材線軸",
  "Intake Studio": "接單工作室",
  "Intake Batch": "批次接單",
  "Print Batches": "列印批次",
  Items: "物料",
  "Bill of Materials": "物料清單",
  Locations: "儲位",
  Transactions: "庫存流水",
  "Cycle Count": "循環盤點",
  "Import Materials": "匯入物料",
  "Access Requests": "准入申請",
  Catalogs: "產品目錄",
  "Price Levels": "價格等級",
  "Quality Dashboard": "品質看板",
  "Quality Plans": "品質計畫",
  "Material Traceability": "物料追溯",
  "Team Members": "團隊成員",
  "Security Audit": "安全稽核",
  Settings: "設定",
  "System Parameters": "系統參數",
  Integrations: "整合",
  License: "授權",
  "Import Orders": "匯入訂單",
  "Scrap Reasons": "報廢原因",
  Dashboard: "首頁",
  Materials: "物料",
  Inventory: "庫存",
  Quality: "品質",
  Logout: "登出",
  "Portal Admin": "門戶管理",
  "Opening...": "正在開啟…",
  "Buyer Portal": "買家門戶",
  "Powered by FilaOps": "由 FilaOps 驅動",
  "Go to Command Center": "前往智能工作台",
  "Go to Intelligent Workbench": "前往智能工作台",
  "Close navigation menu": "關閉選單",
  "Open B2B Portal Admin": "開啟客戶門戶管理",
  "Open the buyer-facing portal": "開啟買家門戶",
};

function tableFor(locale) {
  const lang = String(locale || "").toLowerCase();
  if (lang.startsWith("zh-tw") || lang.startsWith("zh-hk") || lang.startsWith("zh-hant")) {
    return zhTW;
  }
  if (lang.startsWith("zh")) return zhCN;
  return null;
}

export function navLabel(locale, text) {
  if (!text) return text;
  const table = tableFor(locale);
  if (!table) return text;
  return table[text] || text;
}

export function localizeNavGroups(groups, locale, t) {
  return groups.map((group) => ({
    ...group,
    // Stable English key for collapse state; label itself may be localized.
    groupKey: group.label || null,
    label: navLabel(locale, group.label),
    items: group.items.map((item) => ({
      ...item,
      label:
        item.labelKey && typeof t === "function"
          ? t(item.labelKey)
          : navLabel(locale, item.label),
    })),
  }));
}
