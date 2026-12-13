import { useEffect, useMemo, useState } from "react";
import { useApi } from "../../../hooks/useApi";
import { useToast } from "../../../components/Toast";
import Modal from "../../../components/Modal";
import { useI18n } from "../../../hooks/useI18n";
import { scrapReasonName } from "../../../lib/scrapReasonI18n";
import { BATCH_API, partsOnPlate } from "./printBatchHelpers";

/** Minutes since the plate started, as a suggestion for the run time. */
function minutesSince(start) {
  if (!start) return "";
  const ms = Date.now() - new Date(start).getTime();
  return ms > 0 ? String(Math.round(ms / 60000)) : "";
}

export default function ConfirmBatchCountsModal({ batch, isOpen, onClose, onCompleted }) {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const parts = useMemo(() => partsOnPlate(batch?.members), [batch]);
  const [counts, setCounts] = useState(() =>
    Object.fromEntries(parts.map((p) => [p.product_id, { good: p.planned, scrapped: 0 }])),
  );
  const [runMinutes, setRunMinutes] = useState(() =>
    batch?.actual_run_minutes != null ? String(batch.actual_run_minutes) : minutesSince(batch?.actual_start),
  );
  const [reason, setReason] = useState("");
  const [reasons, setReasons] = useState([]);
  const [acceptShort, setAcceptShort] = useState(true);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  const outcomeLabel = (outcome) => {
    const key = `printBatches.confirm.outcome.${outcome}`;
    const translated = t(key);
    return translated === key ? outcome : translated;
  };

  useEffect(() => {
    if (!isOpen) return;
    api
      .get("/api/v1/production-orders/scrap-reasons")
      .then((data) => setReasons(data?.details || []))
      .catch(() => setReasons([]));
  }, [isOpen, api]);

  const setCount = (productId, field, value) => {
    const n = Math.max(0, parseInt(value, 10) || 0);
    setCounts((prev) => ({ ...prev, [productId]: { ...prev[productId], [field]: n } }));
    setPreview(null);
  };

  const problems = parts
    .filter((p) => {
      const c = counts[p.product_id];
      return !c || c.good + c.scrapped !== p.planned;
    })
    .map((p) =>
      t("printBatches.confirm.problemSum", { name: p.name, planned: p.planned }),
    );
  const anyScrap = parts.some((p) => (counts[p.product_id]?.scrapped || 0) > 0);
  if (anyScrap && !reason) problems.push(t("printBatches.confirm.problemScrapReason"));
  if (runMinutes === "" || Number(runMinutes) < 0) {
    problems.push(t("printBatches.confirm.problemRunMinutes"));
  }

  const request = (dryRun) => ({
    dry_run: dryRun,
    run_minutes: Number(runMinutes),
    parts: parts.map((p) => ({ product_id: p.product_id, ...counts[p.product_id] })),
    scrap_reason: anyScrap ? reason : null,
    accept_short: acceptShort,
  });

  const submit = async (dryRun) => {
    if (problems.length) return;
    setBusy(true);
    try {
      const data = await api.post(`${BATCH_API}/${batch.id}/complete`, request(dryRun), { retry: 0 });
      if (dryRun) {
        setPreview(data);
      } else {
        toast.success(t("printBatches.confirm.toastConfirmed", { code: batch.code }));
        onCompleted?.(data);
        onClose();
      }
    } catch (err) {
      toast.error(err?.message || t("printBatches.confirm.toastFailed"));
    } finally {
      setBusy(false);
    }
  };

  if (!batch) return null;
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("printBatches.confirm.title", { code: batch.code })}
      className="w-full max-w-2xl"
    >
      <div className="p-6 space-y-4 text-sm" data-zh-skip>
        <p className="text-gray-400">{t("printBatches.confirm.intro")}</p>
        <table className="w-full">
          <thead className="text-gray-400 text-left">
            <tr>
              <th className="py-1">{t("printBatches.confirm.col.part")}</th>
              <th className="py-1 w-20">{t("printBatches.confirm.col.planned")}</th>
              <th className="py-1 w-24">{t("printBatches.confirm.col.good")}</th>
              <th className="py-1 w-24">{t("printBatches.confirm.col.scrapped")}</th>
            </tr>
          </thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.product_id} className="border-t border-gray-800">
                <td className="py-1 text-white">{p.name}</td>
                <td className="py-1 text-gray-300">{p.planned}</td>
                {["good", "scrapped"].map((field) => (
                  <td key={field} className="py-1">
                    <input
                      type="number"
                      min="0"
                      aria-label={`${p.name} ${field}`}
                      value={counts[p.product_id]?.[field] ?? 0}
                      onChange={(e) => setCount(p.product_id, field, e.target.value)}
                      className="w-20 bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid grid-cols-2 gap-4">
          <label className="block text-gray-300">
            {t("printBatches.confirm.runMinutes")}
            <input
              type="number"
              min="0"
              value={runMinutes}
              onChange={(e) => {
                setRunMinutes(e.target.value);
                setPreview(null);
              }}
              className="mt-1 w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white"
            />
          </label>
          <label className="block text-gray-300">
            {t("printBatches.confirm.scrapReason")}
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={!anyScrap}
              className="mt-1 w-full bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white disabled:opacity-50"
            >
              <option value="">
                {anyScrap
                  ? t("printBatches.confirm.chooseReason")
                  : t("printBatches.confirm.nothingScrapped")}
              </option>
              {reasons.map((r) => (
                <option key={r.code} value={r.code}>
                  {scrapReasonName(t, r)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-gray-300">
          <input
            type="checkbox"
            checked={acceptShort}
            onChange={(e) => setAcceptShort(e.target.checked)}
          />
          {t("printBatches.confirm.acceptShort")}
        </label>
        {problems.length > 0 && (
          <ul className="text-amber-400 list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {preview && (
          <div className="bg-gray-800/60 rounded p-3">
            <div className="text-gray-300 mb-1">
              {t("printBatches.confirm.previewHeader", {
                minutes: preview.run_minutes,
              })}
            </div>
            <ul className="space-y-1">
              {preview.members.map((row) => (
                <li key={row.member_id} className="text-gray-300">
                  {t("printBatches.confirm.previewRow", {
                    orderId: row.order_id,
                    role: row.role,
                    good: row.good,
                    scrapped: row.scrapped,
                    minutes: row.minutes,
                    outcome: outcomeLabel(row.order_outcome),
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-gray-300 hover:text-white">
            {t("printBatches.confirm.cancel")}
          </button>
          <button
            type="button"
            disabled={busy || problems.length > 0}
            onClick={() => submit(true)}
            className="px-4 py-2 rounded bg-gray-700 text-white disabled:opacity-50"
          >
            {t("printBatches.confirm.preview")}
          </button>
          <button
            type="button"
            disabled={busy || problems.length > 0}
            onClick={() => submit(false)}
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            {t("printBatches.confirm.submit")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
