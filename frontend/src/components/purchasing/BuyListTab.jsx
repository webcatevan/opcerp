import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useFormatCurrency } from "../../hooks/useFormatCurrency";
import { useLocale } from "../../contexts/LocaleContext";
import { useI18n } from "../../hooks/useI18n";

/**
 * BuyListTab — consolidated buy list (HARD-7, Layer 1 live view).
 *
 * Answers "across ALL open demand, what do I buy, how much, by when?"
 *
 * Per-row "Create PO" navigates with product / qty / preferred vendor / unit cost
 * so POCreateModal pre-fills without extra API calls.
 */
export default function BuyListTab() {
  const api = useApi();
  const navigate = useNavigate();
  const formatMoney = useFormatCurrency();
  const { locale } = useLocale();
  const { t } = useI18n();

  const [buyList, setBuyList] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [expandedRows, setExpandedRows] = useState(new Set());

  const fetchBuyList = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get("/api/v1/buy-list");
      setBuyList(data);
    } catch (err) {
      setError(err.message || t("purchasing.buyList.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBuyList();
  }, []);

  const toggleRow = (productId) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) {
        next.delete(productId);
      } else {
        next.add(productId);
      }
      return next;
    });
  };

  const handleCreatePO = (item) => {
    const params = new URLSearchParams({
      tab: "orders",
      create_po: "true",
      product_id: String(item.product_id),
      quantity: String(item.suggested_qty),
    });
    if (item.preferred_vendor_id) {
      params.set("vendor_id", String(item.preferred_vendor_id));
    }
    if (item.unit_cost != null && item.unit_cost !== "") {
      params.set("unit_cost", String(item.unit_cost));
    }
    navigate(`/admin/purchasing?${params.toString()}`);
  };

  const formatQty = (qty) => {
    const n = parseFloat(qty);
    if (Number.isInteger(n)) return n.toLocaleString(locale);
    return n.toLocaleString(locale, { maximumFractionDigits: 2 });
  };

  const formatCurrency = (val) => formatMoney(val);

  const formatDate = (d) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString(locale || "zh-CN", {
      month: "short",
      day: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-6 text-red-400" data-zh-skip>
        <p className="font-semibold mb-1">{t("purchasing.buyList.loadFailed")}</p>
        <p className="text-sm">{error}</p>
        <button
          onClick={fetchBuyList}
          className="mt-3 px-3 py-1.5 bg-red-600/20 hover:bg-red-600/40 rounded text-sm"
        >
          {t("purchasing.buyList.retry")}
        </button>
      </div>
    );
  }

  if (!buyList) return null;

  const { summary, items } = buyList;

  return (
    <div className="space-y-6" data-zh-skip>
      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4">
          <div className="text-3xl font-bold text-red-400">
            {summary.components_short}
          </div>
          <div className="text-sm text-gray-400 mt-1">{t("purchasing.buyList.componentsShort")}</div>
        </div>
        <div className="bg-orange-500/10 border border-orange-500/30 rounded-xl p-4">
          <div className="text-2xl font-bold text-orange-400">
            {formatCurrency(summary.total_estimated_buy_value)}
          </div>
          <div className="text-sm text-gray-400 mt-1">{t("purchasing.buyList.estimatedValue")}</div>
        </div>
        <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4">
          <div className="text-3xl font-bold text-blue-400">
            {summary.open_sales_orders_included}
          </div>
          <div className="text-sm text-gray-400 mt-1">{t("purchasing.buyList.openSOs")}</div>
        </div>
        <div className="bg-purple-500/10 border border-purple-500/30 rounded-xl p-4">
          <div className="text-3xl font-bold text-purple-400">
            {summary.open_production_orders_included}
          </div>
          <div className="text-sm text-gray-400 mt-1">{t("purchasing.buyList.openPOs")}</div>
        </div>
      </div>

      {/* Draft-supply transparency notice */}
      {summary.draft_incoming_qty > 0 && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 flex items-start gap-3">
          <svg
            className="w-5 h-5 text-yellow-400 mt-0.5 shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <p className="text-yellow-300 text-sm">
            {t("purchasing.buyList.draftNotice", { qty: formatQty(summary.draft_incoming_qty) })}
          </p>
        </div>
      )}

      {/* Empty state */}
      {items.length === 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-12 text-center">
          <svg
            className="w-12 h-12 text-green-400 mx-auto mb-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <h3 className="text-lg font-semibold text-white mb-2">
            {t("purchasing.buyList.emptyTitle")}
          </h3>
          <p className="text-gray-400 text-sm">
            {t("purchasing.buyList.emptyBody")}
          </p>
          <button
            onClick={fetchBuyList}
            className="mt-4 px-3 py-1.5 bg-gray-700 hover:bg-gray-600 rounded text-sm text-gray-300"
          >
            {t("purchasing.buyList.refresh")}
          </button>
        </div>
      )}

      {/* Buy list table */}
      {items.length > 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between p-4 border-b border-gray-800">
            <h3 className="text-sm font-semibold text-white">
              {t("purchasing.buyList.tableTitle", { count: items.length })}
            </h3>
            <button
              onClick={fetchBuyList}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              {t("purchasing.buyList.refresh")}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-400 border-b border-gray-800">
                  <th className="px-4 py-3 font-medium w-6" />
                  <th className="px-4 py-3 font-medium">{t("purchasing.buyList.col.item")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("purchasing.buyList.col.gross")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("purchasing.buyList.col.onHand")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("purchasing.buyList.col.incoming")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("purchasing.buyList.col.net")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("purchasing.buyList.col.suggested")}</th>
                  <th className="px-4 py-3 font-medium">{t("purchasing.buyList.col.vendor")}</th>
                  <th className="px-4 py-3 font-medium text-right">{t("purchasing.buyList.col.value")}</th>
                  <th className="px-4 py-3 font-medium">{t("purchasing.buyList.col.needBy")}</th>
                  <th className="px-4 py-3 font-medium">{t("purchasing.buyList.col.orderBy")}</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const isExpanded = expandedRows.has(item.product_id);
                  const hasDraft = item.incoming_details?.some(
                    (d) => d.status === "draft"
                  );

                  return (
                    <>
                      <tr
                        key={item.product_id}
                        className="border-b border-gray-800/50 bg-red-500/5 hover:bg-red-500/10 transition-colors"
                      >
                        {/* Expand toggle */}
                        <td className="px-4 py-3">
                          {item.incoming_details?.length > 0 && (
                            <button
                              onClick={() => toggleRow(item.product_id)}
                              className="text-gray-500 hover:text-gray-300"
                            >
                              <svg
                                className={`w-4 h-4 transition-transform ${
                                  isExpanded ? "rotate-90" : ""
                                }`}
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M9 5l7 7-7 7"
                                />
                              </svg>
                            </button>
                          )}
                        </td>

                        {/* SKU / name */}
                        <td className="px-4 py-3">
                          <div className="font-mono text-white text-xs">
                            {item.sku}
                          </div>
                          <div className="text-gray-400 text-xs mt-0.5 truncate max-w-[180px]">
                            {item.name}
                          </div>
                        </td>

                        {/* Gross demand */}
                        <td className="px-4 py-3 text-right text-gray-300">
                          {formatQty(item.gross_demand)}{" "}
                          <span className="text-gray-500 text-xs">
                            {item.unit}
                          </span>
                        </td>

                        {/* On hand */}
                        <td className="px-4 py-3 text-right text-gray-300">
                          {formatQty(item.on_hand)}
                        </td>

                        {/* Incoming */}
                        <td className="px-4 py-3 text-right">
                          <span
                            className={
                              hasDraft
                                ? "text-yellow-400"
                                : "text-blue-400"
                            }
                          >
                            {formatQty(item.incoming_qty)}
                          </span>
                          {hasDraft && (
                            <span className="ml-1 text-yellow-500 text-xs">
                              {t("purchasing.buyList.draftWarn")}
                            </span>
                          )}
                        </td>

                        {/* Net short — highlighted */}
                        <td className="px-4 py-3 text-right">
                          <span className="font-semibold text-red-400">
                            {formatQty(item.net_shortage)}{" "}
                            <span className="text-xs font-normal">
                              {item.unit}
                            </span>
                          </span>
                        </td>

                        {/* Suggested qty */}
                        <td className="px-4 py-3 text-right text-white font-medium">
                          {formatQty(item.suggested_qty)}{" "}
                          <span className="text-gray-500 text-xs font-normal">
                            {item.unit}
                          </span>
                        </td>

                        {/* Vendor / source */}
                        <td className="px-4 py-3">
                          <div className="space-y-1 min-w-[8rem]">
                            {item.preferred_vendor_name || item.preferred_source_shop_name ? (
                              <span className="text-gray-300 block truncate">
                                {item.preferred_vendor_name || item.preferred_source_shop_name}
                              </span>
                            ) : (
                              <span className="text-gray-600 italic text-xs">{t("purchasing.buyList.noVendor")}</span>
                            )}
                            {item.preferred_source_url && (
                              <a
                                href={item.preferred_source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-blue-400 hover:underline block"
                                data-zh-skip
                                onClick={(e) => e.stopPropagation()}
                              >
                                {t("purchasing.buyList.openLink")}
                              </a>
                            )}
                          </div>
                        </td>

                        {/* Estimated value */}
                        <td className="px-4 py-3 text-right text-gray-300">
                          {formatCurrency(item.estimated_buy_value)}
                        </td>

                        {/* Need by */}
                        <td className="px-4 py-3 text-gray-400">
                          {formatDate(item.earliest_need)}
                        </td>

                        {/* Suggested order-by (need − lead time) */}
                        <td className="px-4 py-3 text-gray-400">
                          {formatDate(item.suggested_order_by)}
                          {item.lead_time_days > 0 && (
                            <div className="text-xs text-gray-600">
                              {t("purchasing.buyList.leadDays", {
                                days: item.lead_time_days,
                              })}
                            </div>
                          )}
                        </td>

                        {/* Create PO button */}
                        <td className="px-4 py-3">
                          <button
                            onClick={() => handleCreatePO(item)}
                            className="px-2.5 py-1 bg-blue-600/80 hover:bg-blue-600 rounded text-white text-xs font-medium whitespace-nowrap"
                            title={t("purchasing.buyList.createPOTitle", {
                              sku: item.sku,
                              qty: formatQty(item.suggested_qty),
                              unit: item.unit,
                              vendor: item.preferred_vendor_name ? " · " + item.preferred_vendor_name : "",
                            })}
                          >
                            {t("purchasing.buyList.createPO")}
                          </button>
                        </td>
                      </tr>

                      {/* Expanded incoming PO detail */}
                      {isExpanded && item.incoming_details?.length > 0 && (
                        <tr
                          key={`${item.product_id}-detail`}
                          className="border-b border-gray-800/50 bg-gray-800/30"
                        >
                          <td colSpan={11} className="px-10 py-3">
                            <div className="text-xs text-gray-400 mb-2 font-medium uppercase tracking-wide">
                              {t("purchasing.buyList.openSupply")}
                            </div>
                            <div className="space-y-1">
                              {item.incoming_details.map((d) => (
                                <div
                                  key={d.purchase_order_id}
                                  className="flex items-center gap-4 text-xs"
                                >
                                  <span className="font-mono text-blue-300">
                                    {d.po_number}
                                  </span>
                                  <span className="text-gray-300">
                                    {formatQty(d.quantity)} {item.unit}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-xs ${
                                      d.status === "draft"
                                        ? "bg-yellow-500/20 text-yellow-400"
                                        : d.status === "shipped"
                                        ? "bg-green-500/20 text-green-400"
                                        : "bg-blue-500/20 text-blue-400"
                                    }`}
                                  >
                                    {d.status === "draft"
                                      ? t("purchasing.buyList.draftUncommitted")
                                      : (["ordered","shipped","received","closed","cancelled"].includes(d.status)
                                          ? t(`purchasing.status.${d.status}`)
                                          : d.status)}
                                  </span>
                                  {d.expected_date && (
                                    <span className="text-gray-500">
                                      {t("purchasing.buyList.due", { date: formatDate(d.expected_date) })}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
