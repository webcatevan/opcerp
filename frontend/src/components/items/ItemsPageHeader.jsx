/**
 * Header bar for the Items page.
 * Contains page title, view toggle, action buttons, and recost/pricing result banners.
 */
import { useFormatCurrency } from "../../hooks/useFormatCurrency";
import { useI18n } from "../../hooks/useI18n";

export default function ItemsPageHeader({
  viewMode,
  onViewModeChange,
  loading,
  recosting,
  recostResult,
  onRefresh,
  onRecostAll,
  onClearRecostResult,
  onSuggestPrices,
  suggestPricesResult,
  onClearSuggestPricesResult,
  onNewMaterial,
  onNewItem,
}) {
  const formatCurrency = useFormatCurrency();
  const { t } = useI18n();
  return (
    <div className="space-y-6" data-zh-skip>
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("items.title")}</h1>
          <p className="text-gray-400 mt-1">
            {t("items.subtitle")}
          </p>
        </div>
        <div className="flex gap-2">
          {/* View Toggle */}
          <div className="flex bg-gray-800 rounded-lg p-1 border border-gray-700">
            <button
              data-testid="view-toggle-table"
              onClick={() => onViewModeChange("table")}
              className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                viewMode === "table"
                  ? "bg-blue-600 text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {t("items.view.table")}
            </button>
            <button
              data-testid="view-toggle-cards"
              onClick={() => onViewModeChange("cards")}
              className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                viewMode === "cards"
                  ? "bg-blue-600 text-white"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {t("items.view.cards")}
            </button>
          </div>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 disabled:opacity-50"
            title={t("items.refreshTitle")}
          >
            {loading ? t("items.loading") : t("items.refresh")}
          </button>
          <button
            onClick={onRecostAll}
            disabled={recosting}
            className="px-4 py-2 bg-gray-800 border border-gray-700 text-gray-300 rounded-lg hover:bg-gray-700 hover:text-white disabled:opacity-50"
          >
            {recosting ? t("items.recosting") : t("items.recostAll")}
          </button>
          <button
            onClick={onSuggestPrices}
            className="px-4 py-2 bg-gray-800 border border-gray-700 text-gray-300 rounded-lg hover:bg-gray-700 hover:text-white"
          >
            {t("items.suggestPrices")}
          </button>
          <button
            onClick={onNewMaterial}
            className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-medium transition-colors"
          >
            {t("items.newMaterial")}
          </button>
          <button
            onClick={onNewItem}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
          >
            {t("items.newItem")}
          </button>
        </div>
      </div>

      {/* Recost Result */}
      {recostResult && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-4">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-green-400 font-medium">
                {t("items.recostResult", {
                  updated: recostResult.updated,
                  skipped: recostResult.skipped,
                })}
              </p>
              {recostResult.items?.length > 0 && (
                <div className="mt-2 text-sm text-gray-400 max-h-32 overflow-auto">
                  {recostResult.items.slice(0, 10).map((item, i) => (
                    <div key={i}>
                      {item.sku}: ${item.old_cost.toFixed(2)} → $
                      {item.new_cost.toFixed(2)} ({item.cost_source})
                    </div>
                  ))}
                  {recostResult.items.length > 10 && (
                    <div className="text-gray-500">
                      {t("items.andMore", { count: recostResult.items.length - 10 })}
                    </div>
                  )}
                </div>
              )}
            </div>
            <button
              onClick={onClearRecostResult}
              className="text-gray-500 hover:text-white"
            >
              x
            </button>
          </div>
        </div>
      )}

      {/* Suggest Prices Result */}
      {suggestPricesResult && (
        <div className="bg-purple-500/10 border border-purple-500/30 rounded-xl p-4">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-purple-400 font-medium">
                {t("items.suggestResult", {
                  updated: suggestPricesResult.updated,
                  skipped: suggestPricesResult.skipped,
                })}
              </p>
              {suggestPricesResult.items?.length > 0 && (
                <div className="mt-2 text-sm text-gray-400 max-h-32 overflow-auto">
                  {suggestPricesResult.items.slice(0, 10).map((item, i) => (
                    <div key={i}>
                      {item.sku}: {item.old_price != null ? formatCurrency(item.old_price) : t("items.priceNone")} →{" "}
                      {formatCurrency(item.new_price)}
                    </div>
                  ))}
                  {suggestPricesResult.items.length > 10 && (
                    <div className="text-gray-500">
                      {t("items.andMore", { count: suggestPricesResult.items.length - 10 })}
                    </div>
                  )}
                </div>
              )}
            </div>
            <button
              onClick={onClearSuggestPricesResult}
              className="text-gray-500 hover:text-white"
            >
              x
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
