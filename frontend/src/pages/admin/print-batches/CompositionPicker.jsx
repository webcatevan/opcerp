import { useEffect, useRef, useState } from "react";
import { useApi } from "../../../hooks/useApi";
import { useToast } from "../../../components/Toast";
import Modal from "../../../components/Modal";
import { useI18n } from "../../../hooks/useI18n";
import { BATCH_API, formatMinutes } from "./printBatchHelpers";

function itemsSummary(version, t) {
  return (version?.items || [])
    .map((i) =>
      t("printBatches.picker.itemLine", {
        qty: i.quantity,
        name: i.name || i.sku || t("printBatches.picker.partFallback", { id: i.product_id }),
      }),
    )
    .join(", ");
}

export default function CompositionPicker({ isOpen, onClose, printerModel, onCreated }) {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [compositions, setCompositions] = useState([]);
  const [chosen, setChosen] = useState(null);
  const [plan, setPlan] = useState(null);
  const [orders, setOrders] = useState([]);
  const [runOp, setRunOp] = useState("");
  const [runs, setRuns] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const query = printerModel ? `?printer_model=${encodeURIComponent(printerModel)}` : "";
    api
      .get(`/api/v1/pro/compositions${query}`)
      .then((data) => setCompositions(data?.compositions || []))
      .catch((err) => toast.error(err?.message || t("printBatches.picker.loadFailed")));
  }, [isOpen, printerModel, api, toast, t]);

  const latestChoice = useRef(0);

  const choose = async (composition) => {
    const token = ++latestChoice.current;
    setChosen(composition);
    setPlan(null);
    setOrders([]);
    setRunOp("");
    setRuns("");
    const version = composition.current_version;
    try {
      const preview = await api.post(`${BATCH_API}/from-composition`, {
        composition_version_id: version.id,
        preview: true,
      });
      let open = [];
      if (version.items.length === 1) {
        const data = await api.get(`${BATCH_API}/candidates`);
        open = (data?.candidates || []).filter(
          (c) => c.product.id === version.items[0].product_id,
        );
      }
      if (token !== latestChoice.current) return;
      setPlan(preview);
      setOrders(open);
    } catch (err) {
      if (token === latestChoice.current) {
        toast.error(err?.message || t("printBatches.picker.planFailed"));
      }
    }
  };

  const makeBatch = async () => {
    setBusy(true);
    try {
      const batch = await api.post(
        `${BATCH_API}/from-composition`,
        { composition_version_id: chosen.current_version.id, preview: false },
        { retry: 0 },
      );
      toast.success(
        t("printBatches.picker.madeBatch", {
          batch: batch.code,
          composition: chosen.code,
        }),
      );
      onCreated?.(batch);
      onClose();
    } catch (err) {
      toast.error(err?.message || t("printBatches.picker.makeFailed"));
    } finally {
      setBusy(false);
    }
  };

  const runForOrder = async () => {
    setBusy(true);
    try {
      const body = {
        plates: [
          {
            composition_version_id: chosen.current_version.id,
            operation_id: Number(runOp),
          },
        ],
        ...(runs ? { runs: Number(runs) } : {}),
      };
      const result = await api.post(`${BATCH_API}/repeat`, body, { retry: 0 });
      toast.success(
        t("printBatches.picker.runsMade", {
          batches: result.batches.length,
          runs: result.runs,
        }),
      );
      onCreated?.(result.batches[0]);
      onClose();
    } catch (err) {
      toast.error(err?.message || t("printBatches.picker.runFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("printBatches.picker.title")}
      className="w-full max-w-3xl"
    >
      <div className="p-6 space-y-4 text-sm" data-zh-skip>
        {compositions.length === 0 && (
          <p className="text-gray-400">
            {printerModel
              ? t("printBatches.picker.emptyForModel", { model: printerModel })
              : t("printBatches.picker.empty")}
          </p>
        )}
        <ul className="max-h-64 overflow-y-auto divide-y divide-gray-800">
          {compositions.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => choose(c)}
                className={`w-full text-left px-3 py-2 hover:bg-gray-800 ${
                  chosen?.id === c.id ? "bg-gray-800" : ""
                }`}
              >
                <span className="text-white font-medium">{c.code}</span>{" "}
                <span className="text-gray-400">
                  v{c.current_version?.version} ·{" "}
                  {c.printer_model || t("printBatches.picker.modelUnknown")}
                </span>
                {c.verbatim && (
                  <span className="ml-2 text-xs text-amber-300">
                    {t("printBatches.picker.verbatim")}
                  </span>
                )}
                <div className="text-gray-400">
                  {itemsSummary(c.current_version, t)} ·{" "}
                  {formatMinutes(c.current_version?.plate_time_minutes)}
                </div>
              </button>
            </li>
          ))}
        </ul>
        {plan && (
          <div className="bg-gray-800/60 rounded p-3 space-y-2">
            <div className="text-gray-300">
              {plan.nozzle
                ? t("printBatches.picker.planHeaderNozzle", {
                    code: plan.code,
                    version: plan.version,
                    model: plan.printer_model,
                    nozzle: plan.nozzle,
                  })
                : t("printBatches.picker.planHeader", {
                    code: plan.code,
                    version: plan.version,
                    model: plan.printer_model,
                  })}
            </div>
            {plan.parts.map((part) => (
              <div key={part.product_id} className="text-gray-300">
                {t("printBatches.picker.partHolds", {
                  id: part.product_id,
                  holds: part.plate_holds,
                })}{" "}
                {part.takes
                  .map((take) =>
                    t("printBatches.picker.takeLine", {
                      code: take.order_code,
                      qty: take.quantity,
                      split: take.splits_order
                        ? t("printBatches.picker.split")
                        : "",
                    }),
                  )
                  .join(", ") || t("printBatches.picker.noOpenOrders")}
                {part.topup > 0 && (
                  <span className="text-amber-300">
                    {" "}
                    {t("printBatches.picker.topup", { qty: part.topup })}
                  </span>
                )}
              </div>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={makeBatch}
              className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
            >
              {t("printBatches.picker.makeBatch")}
            </button>
          </div>
        )}
        {plan && orders.length > 0 && (
          <div className="bg-gray-800/60 rounded p-3 space-y-2">
            <div className="text-gray-300">{t("printBatches.picker.runForOrderIntro")}</div>
            <div className="flex gap-2 items-center">
              <select
                value={runOp}
                onChange={(e) => setRunOp(e.target.value)}
                aria-label={t("printBatches.picker.orderAria")}
                className="bg-gray-900 border border-gray-700 rounded px-2 py-1 text-white"
              >
                <option value="">{t("printBatches.picker.chooseOrder")}</option>
                {orders.map((o) => (
                  <option key={o.operation_id} value={o.operation_id}>
                    {t("printBatches.picker.orderOption", {
                      code: o.order_code,
                      qty: o.quantity,
                    })}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                placeholder={t("printBatches.picker.allRuns")}
                aria-label={t("printBatches.picker.runsAria")}
                value={runs}
                onChange={(e) => setRuns(e.target.value)}
                className="w-24 bg-gray-900 border border-gray-700 rounded px-2 py-1 text-white"
              />
              <button
                type="button"
                disabled={busy || !runOp}
                onClick={runForOrder}
                className="px-3 py-1 rounded bg-gray-700 text-white disabled:opacity-50"
              >
                {t("printBatches.picker.runForOrder")}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
