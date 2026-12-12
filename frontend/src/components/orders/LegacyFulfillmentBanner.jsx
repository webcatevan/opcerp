/**
 * LegacyFulfillmentBanner - LEGACY-1 amber data-health banner + confirm
 * dialog for orders whose status claims shipment without evidence.
 *
 * Extracted from OrderDetail.jsx (DEBT-1 D1-C). Markup and handler moved
 * verbatim; the page decides visibility and refreshes data via onResolved.
 */
import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../Toast";
import { useI18n } from "../../hooks/useI18n";

export default function LegacyFulfillmentBanner({ order, orderId, onResolved }) {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();

  // LEGACY-1: legacy fulfillment resolution state
  // legacyResolveAction is "close_out" | "reopen" | null (null = modal closed)
  const [legacyResolveAction, setLegacyResolveAction] = useState(null);
  const [resolvingLegacy, setResolvingLegacy] = useState(false);

  // LEGACY-1: resolve a legacy fulfillment mismatch (close_out | reopen)
  const handleResolveLegacyFulfillment = async () => {
    if (!legacyResolveAction) return;
    setResolvingLegacy(true);
    try {
      await api.post(
        `/api/v1/sales-orders/${orderId}/resolve-legacy-fulfillment`,
        { action: legacyResolveAction }
      );
      toast.success(
        legacyResolveAction === "close_out"
          ? t("orderDetail.legacy.toast.closed", { number: order.order_number })
          : t("orderDetail.legacy.toast.reopened", { number: order.order_number })
      );
      setLegacyResolveAction(null);
      onResolved();
    } catch (err) {
      toast.error(err.message || t("orderDetail.legacy.toast.failed"));
    } finally {
      setResolvingLegacy(false);
    }
  };

  return (
    <>
        <div className="rounded-xl border border-[var(--status-amber)]/40 bg-[var(--status-amber-tint)] p-4" data-zh-skip>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--status-amber)] mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-[var(--status-amber)]">
                  {t("orderDetail.legacy.title")}
                </p>
                <p className="mt-1 text-sm text-[var(--status-amber)]/80">
                  {t("orderDetail.legacy.body", {
                    status: order.status.replace(/_/g, " "),
                  })}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                onClick={() => setLegacyResolveAction("close_out")}
                className="rounded-lg bg-[var(--orange)] px-3 py-2 text-sm font-medium text-white hover:bg-[var(--orange-press)]"
              >
                {t("orderDetail.legacy.closeOut")}
              </button>
              <button
                onClick={() => setLegacyResolveAction("reopen")}
                className="rounded-lg border border-[var(--rule-hair)] bg-[var(--paper-sunk)] px-3 py-2 text-sm font-medium text-[var(--ink-2)] hover:bg-[var(--rule-hair)]"
              >
                {t("orderDetail.legacy.reopen")}
              </button>
            </div>
          </div>
        </div>

      {/* LEGACY-1: confirm dialog for legacy fulfillment resolution */}
      {legacyResolveAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
          onClick={() => !resolvingLegacy && setLegacyResolveAction(null)}
          data-zh-skip
        >
          <div
            className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl p-6 max-w-md w-full mx-4 shadow-[var(--shadow-pop)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-[var(--ink)] mb-2">
              {legacyResolveAction === "close_out"
                ? t("orderDetail.legacy.closeOut")
                : t("orderDetail.legacy.reopen")}
            </h3>
            {legacyResolveAction === "close_out" ? (
              <p className="text-[var(--ink-3)] text-sm mb-4">
                {t("orderDetail.legacy.closeOutBody")}
              </p>
            ) : (
              <p className="text-[var(--ink-3)] text-sm mb-4">
                {t("orderDetail.legacy.reopenBody")}
              </p>
            )}
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setLegacyResolveAction(null)}
                disabled={resolvingLegacy}
                className="px-4 py-2 bg-[var(--paper-sunk)] text-[var(--ink-2)] border border-[var(--rule-hair)] rounded-lg hover:bg-[var(--rule-hair)] disabled:opacity-50"
              >
                {t("orderDetail.legacy.cancel")}
              </button>
              <button
                onClick={handleResolveLegacyFulfillment}
                disabled={resolvingLegacy}
                className="px-4 py-2 bg-[var(--orange)] text-white rounded-lg hover:bg-[var(--orange-press)] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {resolvingLegacy
                  ? t("orderDetail.legacy.working")
                  : legacyResolveAction === "close_out"
                  ? t("orderDetail.legacy.confirmClose")
                  : t("orderDetail.legacy.confirmReopen")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
