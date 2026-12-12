/**
 * CancelOrderModal + DeleteOrderModal - Confirmation modals for order actions.
 *
 * Extracted from OrderDetail.jsx (ARCHITECT-002)
 */
import { useState } from "react";
import { useI18n } from "../../hooks/useI18n";

export function CancelOrderModal({ orderNumber, onCancel, onClose }) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" data-zh-skip>
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20">
        <div
          className="fixed inset-0 bg-black/70"
          onClick={onClose}
        />
        <div className="relative bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl shadow-[var(--shadow-pop)] max-w-md w-full mx-auto p-6">
          <h3 className="text-lg font-semibold text-[var(--ink)] mb-4">
            {t("orderDetail.cancelModal.title", { number: orderNumber })}
          </h3>
          <p className="text-[var(--ink-3)] mb-4">
            {t("orderDetail.cancelModal.body")}
          </p>
          <div className="mb-4">
            <label className="block text-sm text-[var(--ink-3)] mb-2">
              {t("orderDetail.cancelModal.reason")}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-[var(--paper-sunk)] border border-[var(--rule-hair)] rounded-lg px-4 py-2 text-[var(--ink)]"
              rows={3}
              placeholder={t("orderDetail.cancelModal.placeholder")}
            />
          </div>
          <div className="flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-[var(--paper-sunk)] text-[var(--ink-2)] border border-[var(--rule-hair)] rounded-lg hover:bg-[var(--rule-hair)]"
            >
              {t("orderDetail.cancelModal.keep")}
            </button>
            <button
              onClick={() => onCancel(reason)}
              className="px-4 py-2 bg-[var(--status-amber)] text-white rounded-lg hover:opacity-90"
            >
              {t("orderDetail.cancelModal.confirm")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DeleteOrderModal({ orderNumber, onDelete, onClose }) {
  const { t } = useI18n();
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" data-zh-skip>
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20">
        <div
          className="fixed inset-0 bg-black/70"
          onClick={onClose}
        />
        <div className="relative bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl shadow-[var(--shadow-pop)] max-w-md w-full mx-auto p-6">
          <h3 className="text-lg font-semibold text-[var(--ink)] mb-4">
            {t("orderDetail.deleteModal.title", { number: orderNumber })}
          </h3>
          <p className="text-[var(--ink-3)] mb-4">
            {t("orderDetail.deleteModal.body")}
          </p>
          <div className="flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-[var(--paper-sunk)] text-[var(--ink-2)] border border-[var(--rule-hair)] rounded-lg hover:bg-[var(--rule-hair)]"
            >
              {t("orderDetail.deleteModal.keep")}
            </button>
            <button
              onClick={onDelete}
              className="px-4 py-2 bg-[var(--status-red)] text-white rounded-lg hover:opacity-90"
            >
              {t("orderDetail.deleteModal.confirm")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
