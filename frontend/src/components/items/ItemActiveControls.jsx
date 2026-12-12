/**
 * ItemActiveControls - Deactivate / Reactivate controls for the item edit form.
 *
 * Deactivate calls the soft-delete endpoint (DELETE /api/v1/items/:id), which
 * refuses items with stock on hand or active BOMs; the server's reason is
 * shown inline. Reactivate PATCHes `active: true`. The response body is never
 * parsed on success (DELETE may return JSON or nothing); errors are read
 * defensively for the same reason.
 */
import { useState } from "react";
import { API_URL } from "../../config/api";
import ConfirmDialog from "../ConfirmDialog";
import { useI18n } from "../../hooks/useI18n";

async function errorMessage(res, fallback) {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
  } catch {
    // empty or non-JSON body
  }
  return fallback;
}

export default function ItemActiveControls({ item, onChanged, disabled = false }) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  if (!item?.id) return null;
  const isInactive = item.active === false;

  const run = async (request, failure, nextActive) => {
    setBusy(true);
    setError(null);
    try {
      const res = await request();
      if (!res.ok) throw new Error(await errorMessage(res, failure));
      setConfirming(false);
      onChanged?.({ ...item, active: nextActive });
    } catch (err) {
      setConfirming(false);
      setError(err.message || failure);
    } finally {
      setBusy(false);
    }
  };

  const deactivate = () =>
    run(
      () =>
        fetch(`${API_URL}/api/v1/items/${item.id}`, {
          method: "DELETE",
          credentials: "include",
        }),
      t("items.form.deactivateFailed"),
      false
    );

  const reactivate = () =>
    run(
      () =>
        fetch(`${API_URL}/api/v1/items/${item.id}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: true }),
        }),
      t("items.form.reactivateFailed"),
      true
    );

  return (
    <div className="mb-4 space-y-2" data-zh-skip>
      {isInactive && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 text-sm text-yellow-300"
        >
          <span>{t("items.form.inactiveBanner")}</span>
          <button
            type="button"
            onClick={reactivate}
            disabled={busy || disabled}
            className="rounded-lg bg-green-600 px-3 py-1.5 font-medium text-white hover:bg-green-700 disabled:opacity-50"
          >
            {busy ? t("items.form.reactivating") : t("items.form.reactivate")}
          </button>
        </div>
      )}
      {!isInactive && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={busy || disabled}
            className="rounded-lg border border-red-500/40 px-3 py-1.5 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50"
          >
            {t("items.form.deactivate")}
          </button>
        </div>
      )}
      {disabled && (
        <p className="text-xs text-gray-400">
          {t("items.form.saveBeforeStatus")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      <ConfirmDialog
        isOpen={confirming}
        title={t("items.form.confirmDeactivateTitle")}
        message={t("items.form.confirmDeactivateMessage", {
          sku: item.sku || t("items.form.confirmDeactivateSkuFallback"),
        })}
        confirmLabel={t("items.form.confirmDeactivate")}
        confirmVariant="danger"
        isLoading={busy}
        onConfirm={deactivate}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
