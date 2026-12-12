import { statusColors } from "./constants";
import EmptyState from "../EmptyState";
import { useFormatCurrency } from "../../hooks/useFormatCurrency";
import { useLocale } from "../../contexts/LocaleContext";
import { useI18n } from "../../hooks/useI18n";

export default function PurchaseOrdersTab({
  filteredOrders,
  totalOrders,
  hasActiveFilters,
  onClearFilters,
  onCreatePO,
  onViewPO,
  onStatusChange,
  onReceivePO,
  onDeletePO,
  onCancelPO,
}) {
  const { t } = useI18n();
  const formatCurrency = useFormatCurrency();
  const { locale } = useLocale();
  const formatDate = (value) =>
    value
      ? new Date(value.includes("T") ? value : `${value}T00:00:00`).toLocaleDateString(
          locale || "zh-CN",
        )
      : "-";

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden" data-zh-skip>
      <table className="w-full">
        <thead className="bg-gray-800/50">
          <tr>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.number")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.vendor")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.status")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.orderDate")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.expected")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.received")}
            </th>
            <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.total")}
            </th>
            <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.lines")}
            </th>
            <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.po.col.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {filteredOrders.map((po) => (
            <tr
              key={po.id}
              className="border-b border-gray-800 hover:bg-gray-800/50"
            >
              <td className="py-3 px-4 text-white font-medium">
                {po.po_number}
              </td>
              <td className="py-3 px-4 text-gray-300">{po.vendor_name}</td>
              <td className="py-3 px-4">
                <span
                  className={`px-2 py-1 rounded-full text-xs ${
                    statusColors[po.status]
                  }`}
                >
                  {["draft","ordered","shipped","received","closed","cancelled"].includes(po.status)
                    ? t(`purchasing.status.${po.status}`)
                    : po.status}
                </span>
              </td>
              <td className="py-3 px-4 text-gray-400">
                {formatDate(po.order_date)}
              </td>
              <td className="py-3 px-4 text-gray-400">
                {formatDate(po.expected_date)}
              </td>
              <td className="py-3 px-4 text-gray-400">
                {formatDate(po.received_date)}
              </td>
              <td className="py-3 px-4 text-right text-green-400 font-medium">
                {formatCurrency(po.total_amount || 0)}
              </td>
              <td className="py-3 px-4 text-center text-gray-400">
                {po.line_count}
              </td>
              <td className="py-3 px-4 text-right space-x-2">
                <button
                  onClick={() => onViewPO(po.id)}
                  className="text-blue-400 hover:text-blue-300 text-sm"
                >
                  {t("purchasing.po.action.view")}
                </button>
                {po.status === "draft" && (
                  <button
                    onClick={() => onStatusChange(po.id, "ordered")}
                    className="text-green-400 hover:text-green-300 text-sm"
                  >
                    {t("purchasing.po.action.order")}
                  </button>
                )}
                {(po.status === "ordered" || po.status === "shipped") && (
                  <button
                    onClick={() => onReceivePO(po.id)}
                    className="text-purple-400 hover:text-purple-300 text-sm"
                  >
                    {t("purchasing.po.action.receive")}
                  </button>
                )}
                {po.status === "draft" && (
                  <button
                    onClick={() => onDeletePO(po.id, po.po_number)}
                    className="text-red-400 hover:text-red-300 text-sm"
                  >
                    {t("purchasing.po.action.delete")}
                  </button>
                )}
                {!["draft", "closed", "cancelled"].includes(po.status) && (
                  <button
                    onClick={() => onCancelPO(po.id, po.po_number)}
                    className="text-orange-400 hover:text-orange-300 text-sm"
                  >
                    {t("purchasing.po.action.cancel")}
                  </button>
                )}
              </td>
            </tr>
          ))}
          {filteredOrders.length === 0 && (
            <tr>
              <td colSpan={9} className="py-4">
                {hasActiveFilters ? (
                  <EmptyState
                    icon="filter"
                    title={t("purchasing.po.empty.filtered")}
                    onClearFilters={onClearFilters}
                  />
                ) : (
                  <EmptyState
                    icon="inventory"
                    title={t("purchasing.po.empty.title")}
                    description={t("purchasing.po.empty.description")}
                    actionLabel={t("purchasing.po.empty.action")}
                    onAction={onCreatePO}
                  />
                )}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
