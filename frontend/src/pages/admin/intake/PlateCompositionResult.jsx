/**
 * Result view after a plate-composition intake commit.
 */
import { useI18n } from "../../../hooks/useI18n";
import { formatGrams, formatMinutes, partLabel } from "./plateCompositionPlan";

export default function PlateCompositionResult({ result, rows, onStartOver }) {
  const { t } = useI18n();
  const parts = result.parts ?? [];
  const compositions = result.compositions ?? [];
  const created = parts.filter((p) => p.action === "create").length;
  const linked = parts.length - created;
  const rowByKey = Object.fromEntries(rows.map((row) => [row.key, row]));

  return (
    <div className="space-y-5" data-zh-skip>
      <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4">
        <h2 className="text-green-400 font-semibold">{t("intake.result.title")}</h2>
        <p className="text-gray-300 text-sm mt-1">
          {t("intake.result.summary", {
            created,
            linked,
            layouts: compositions.length,
          })}
        </p>
      </div>

      <div className="bg-gray-800/50 rounded-lg p-4 space-y-1">
        <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">
          {t("intake.result.parts")}
        </h3>
        {parts.map((p) => {
          const row = rowByKey[p.key];
          const sku = p.sku || row?.linked?.sku;
          return (
            <div
              key={p.key}
              className="flex items-center justify-between text-sm bg-gray-800 rounded px-3 py-1.5"
            >
              <span className="text-gray-300">{row ? partLabel(row.part) : p.key}</span>
              <span className="flex items-center gap-3">
                <a href="/admin/items" className="text-blue-300 font-mono hover:underline">
                  {sku || `#${p.product_id}`}
                </a>
                <span className="text-gray-500 text-xs">
                  {p.action === "create"
                    ? t("intake.result.newPart")
                    : t("intake.result.existingPart")}
                </span>
              </span>
            </div>
          );
        })}
      </div>

      <div className="bg-gray-800/50 rounded-lg p-4 space-y-1">
        <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-2">
          {t("intake.result.plateLayouts")}
        </h3>
        {compositions.map((c) => (
          <div
            key={c.composition_id}
            className="flex items-center justify-between text-sm bg-gray-800 rounded px-3 py-1.5"
          >
            <span className="text-gray-400">
              {t("intake.result.plate", { index: c.plate_index })}
            </span>
            <span className="flex items-center gap-3">
              <span className="text-white font-mono">{c.code}</span>
              <span className="text-gray-500 text-xs">
                {[
                  `v${c.version}`,
                  formatMinutes(c.plate_time_minutes),
                  formatGrams(c.total_grams),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
          </div>
        ))}
      </div>

      {result.parent && (
        <div className="bg-gray-800/50 rounded-lg p-4 space-y-1">
          <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
            {t("intake.result.assemblyParent")}
          </h3>
          <a href="/admin/items" className="text-blue-300 font-mono hover:underline">
            {result.parent.sku}
          </a>
          <p className="text-gray-400 text-sm">
            {t("intake.result.parentDetail", {
              steps: result.parent.operation_count,
              materials: result.parent.material_count,
            })}
          </p>
        </div>
      )}

      <div className="flex justify-between">
        <a
          href="/admin/items"
          className="border border-gray-700 text-gray-300 hover:bg-gray-800 px-4 py-2 rounded-lg transition-colors"
        >
          {t("intake.result.viewItems")}
        </a>
        <button
          type="button"
          onClick={onStartOver}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors"
        >
          {t("intake.result.another")}
        </button>
      </div>
    </div>
  );
}
