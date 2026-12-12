/**
 * OrderHeaderActions - Header action buttons (Refresh, Print Packing Slip).
 *
 * Extracted from OrderDetail.jsx (DEBT-1 D1-C).
 */
import { API_URL } from "../../config/api";
import { useI18n } from "../../hooks/useI18n";

export default function OrderHeaderActions({ orderId, refreshing, onRefresh }) {
  const { t } = useI18n();
  return (
        <div className="flex gap-2" data-zh-skip>
          <button
            onClick={onRefresh}
            disabled={refreshing}
            className="px-4 py-2 bg-[var(--paper-sunk)] text-[var(--ink-2)] border border-[var(--rule-hair)] rounded-lg hover:bg-[var(--rule-hair)] disabled:opacity-50"
            title={t("orderDetail.refreshTitle")}
          >
            {refreshing ? t("orderDetail.refreshing") : t("orderDetail.refresh")}
          </button>
          <button
            onClick={() =>
              window.open(
                `${API_URL}/api/v1/sales-orders/${orderId}/packing-slip/pdf`,
                "_blank"
              )
            }
            className="px-4 py-2 bg-[var(--paper-sunk)] text-[var(--ink-2)] border border-[var(--rule-hair)] rounded-lg hover:bg-[var(--rule-hair)]"
            title={t("orderDetail.printSlipTitle")}
          >
            {t("orderDetail.printSlip")}
          </button>
        </div>
  );
}
