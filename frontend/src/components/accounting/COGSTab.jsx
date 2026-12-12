/**
 * COGSTab - Cost of Goods Sold summary with period selector, summary cards, and breakdown.
 */
/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect } from "react";
import { API_URL } from "../../config/api";
import { useFormatCurrency } from "../../hooks/useFormatCurrency";
import { useI18n } from "../../hooks/useI18n";

export default function COGSTab() {
  const { t } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [days, setDays] = useState(30);

  useEffect(() => {
    fetchCOGS();
  }, [days]);

  const fetchCOGS = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `${API_URL}/api/v1/admin/accounting/cogs-summary?days=${days}`,
        {
          credentials: "include",
        }
      );
      if (res.ok) {
        setData(await res.json());
      } else {
        setError(
          t("accounting.common.loadFailed", {
            status: res.status,
            statusText: res.statusText,
          }),
        );
      }
    } catch (err) {
      console.error("Error fetching COGS:", err);
      setError(t("accounting.common.networkError", { message: err.message }));
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = useFormatCurrency();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-900/30 border border-red-700 rounded-xl p-4 flex items-center gap-3">
        <svg className="w-5 h-5 text-red-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <div className="flex-1">
          <p className="text-red-400 font-medium text-sm">{error}</p>
          <p className="text-gray-500 text-xs mt-1">{t("accounting.common.checkBackend")}</p>
        </div>
        <button
          onClick={fetchCOGS}
          className="px-3 py-1 bg-red-600/20 text-red-400 rounded hover:bg-red-600/30 text-sm"
        >
          {t("accounting.common.retry")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-zh-skip>
      {/* Period Selector */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <div className="flex items-center gap-4">
          <label className="text-sm text-gray-400">{t("accounting.cogs.periodLabel")}</label>
          <select
            value={days}
            onChange={(e) => setDays(parseInt(e.target.value))}
            className="bg-gray-800 border border-gray-700 text-white rounded px-3 py-1.5 text-sm"
          >
            <option value={7}>{t("accounting.cogs.last7")}</option>
            <option value={30}>{t("accounting.cogs.last30")}</option>
            <option value={90}>{t("accounting.cogs.last90")}</option>
            <option value={365}>{t("accounting.cogs.last365")}</option>
          </select>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <div className="text-gray-400 text-sm mb-1">{t("accounting.cogs.ordersShipped")}</div>
          <div className="text-2xl font-bold text-white">
            {data?.orders_shipped || 0}
          </div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <div className="text-gray-400 text-sm mb-1">
            {t("accounting.cogs.revenue")}
            <span
              className="ml-1 text-xs"
              title={t("accounting.cogs.revenueTip")}
            >
              ℹ️
            </span>
          </div>
          <div className="text-2xl font-bold text-green-400">
            {formatCurrency(data?.revenue)}
          </div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <div className="text-gray-400 text-sm mb-1">
            {t("accounting.cogs.outOfPocket")}
            <span
              className="ml-1 text-xs"
              title={t("accounting.cogs.outOfPocketTip")}
            >
              ℹ️
            </span>
          </div>
          <div className="text-2xl font-bold text-red-400">
            {formatCurrency(data?.out_of_pocket_cogs)}
          </div>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <div className="text-gray-400 text-sm mb-1">
            {t("accounting.cogs.grossProfit")}
            <span
              className="ml-1 text-xs"
              title={t("accounting.cogs.grossProfitTip")}
            >
              ℹ️
            </span>
          </div>
          <div className="text-2xl font-bold text-green-400">
            {formatCurrency(data?.gross_profit)}
          </div>
          <div className="text-xs text-gray-500 mt-1">
            {t("accounting.dashboard.marginPct", {
              pct: (data?.gross_margin_pct || 0).toFixed(1),
            })}
          </div>
        </div>
      </div>

      {/* Secondary: full product-cost COGS for margin analysis */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-gray-400 text-sm">
              {t("accounting.cogs.fullProductCogs")}
              <span className="ml-2 text-xs text-gray-500 font-normal">
                {t("accounting.cogs.fullProductCogsNote")}
              </span>
            </div>
            <div className="text-xs text-gray-500 mt-1">
              {t("accounting.cogs.fullProductCogsHint")}
            </div>
          </div>
          <div className="text-xl font-bold text-white">
            {formatCurrency(data?.full_product_cogs)}
          </div>
        </div>
        {data?.reconciliation && (
          <div className="border-t border-gray-700 mt-3 pt-3 text-xs text-gray-500 flex flex-wrap items-center gap-1">
            <span>
              {t("accounting.cogs.reconFull", {
                amount: formatCurrency(data.full_product_cogs),
              })}
            </span>
            <span>+</span>
            <span>
              {t("accounting.cogs.reconPackaging", {
                amount: formatCurrency(data.reconciliation.packaging_5010),
              })}
            </span>
            <span>&minus;</span>
            <span>
              {t("accounting.cogs.reconVariance", {
                amount: formatCurrency(data.reconciliation.completion_variance_5200),
              })}
            </span>
            <span>=</span>
            <span className="text-gray-300 font-medium">
              {t("accounting.cogs.reconOutOfPocket", {
                amount: formatCurrency(data.out_of_pocket_cogs),
              })}
            </span>
          </div>
        )}
      </div>

      {/* COGS Breakdown */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-white mb-4">
          {t("accounting.cogs.breakdown")}
          <span className="ml-2 text-xs text-gray-400 font-normal">
            {t("accounting.cogs.breakdownNote")}
          </span>
        </h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-gray-400">{t("accounting.cogs.materials")}</span>
            <span className="text-white font-medium">
              {formatCurrency(data?.cogs?.materials)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-400">{t("accounting.cogs.labor")}</span>
            <span className="text-white font-medium">
              {formatCurrency(data?.cogs?.labor)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-gray-400">{t("accounting.cogs.packaging")}</span>
            <span className="text-white font-medium">
              {formatCurrency(data?.cogs?.packaging)}
            </span>
          </div>
          <div className="border-t border-gray-700 pt-3 flex items-center justify-between">
            <span className="text-white font-semibold">{t("accounting.cogs.totalLegacy")}</span>
            <span className="text-red-400 font-bold">
              {formatCurrency(data?.cogs?.total)}
            </span>
          </div>
          {data?.shipping_expense > 0 && (
            <>
              <div className="border-t border-gray-700 pt-3 mt-3">
                <div className="text-xs text-gray-500 mb-2">
                  {t("accounting.cogs.opexNote")}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">{t("accounting.cogs.shippingExpense")}</span>
                  <span className="text-gray-400 font-medium">
                    {formatCurrency(data?.shipping_expense)}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
