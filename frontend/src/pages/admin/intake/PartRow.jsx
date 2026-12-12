/**
 * One row of the parts table for plate-composition intake.
 */
import { useState } from "react";
import { useI18n } from "../../../hooks/useI18n";
import ProductSearchPicker from "./ProductSearchPicker";
import { formatGrams, formatMinutes, ITEM_TYPES, partLabel } from "./plateCompositionPlan";

const inputClass =
  "w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:border-blue-500";
const labelClass = "block text-xs text-gray-400 mb-1";

function LinkedPart({ row, id, onChange }) {
  const { t } = useI18n();
  const [changing, setChanging] = useState(false);
  const proposals = row.part.existing_parts ?? [];
  const pick = (product) => {
    onChange({ linked: product });
    setChanging(false);
  };
  return (
    <div className="space-y-2">
      {row.linked && (
        <div className="flex items-center justify-between gap-3 bg-gray-800 rounded px-3 py-2">
          <span className="text-sm text-gray-200">
            <span className="font-mono text-blue-300">{row.linked.sku}</span>
            {row.linked.name ? ` — ${row.linked.name}` : ""}
          </span>
          <button
            type="button"
            onClick={() => setChanging((open) => !open)}
            className="text-sm text-gray-400 hover:text-gray-200"
          >
            {changing ? t("intake.part.keep") : t("intake.part.change")}
          </button>
        </div>
      )}
      {proposals.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
          {t("intake.part.sameMesh")}
          {proposals.map((p) => (
            <button
              key={p.product_id}
              type="button"
              onClick={() => pick(p)}
              aria-pressed={row.linked?.product_id === p.product_id}
              className="border border-gray-700 rounded px-2 py-0.5 hover:bg-gray-800 aria-pressed:border-blue-500"
            >
              {p.sku}
            </button>
          ))}
        </div>
      )}
      {(!row.linked || changing) && (
        <ProductSearchPicker
          inputId={id}
          onPick={(p) => pick({ product_id: p.id, sku: p.sku, name: p.name })}
        />
      )}
    </div>
  );
}

export default function PartRow({ row, index, showPerParent, onChange }) {
  const { t } = useI18n();
  const { part } = row;
  const id = (field) => `part-${index}-${field}`;
  const numbers = [
    part.piece_grams > 0 && formatGrams(part.piece_grams),
    part.piece_minutes > 0 && formatMinutes(part.piece_minutes),
  ].filter(Boolean);
  const itemTypeLabel = (value) => {
    if (value === "component") return t("intake.itemType.component");
    if (value === "finished_good") return t("intake.itemType.finishedGoodLoose");
    return ITEM_TYPES.find((type) => type.value === value)?.label || value;
  };
  return (
    <div
      role="group"
      aria-label={t("intake.part.aria", { name: partLabel(part) })}
      className="bg-gray-800/50 border border-gray-700 rounded-lg p-4 space-y-3"
      data-zh-skip
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-white font-medium">{partLabel(part)}</span>
        <span className="text-sm text-gray-400">
          {part.plates
            .map((p) => t("intake.part.plateCount", { index: p.plate_index, count: p.count }))
            .join(" · ")}
        </span>
        {numbers.length > 0 && (
          <span className="text-xs text-gray-500">
            {t("intake.part.oneCopy", { numbers: numbers.join(" · ") })}
          </span>
        )}
        {part.mesh_hash && (
          <span className="text-xs text-gray-600 font-mono">
            {t("intake.part.mesh", { hash: part.mesh_hash.slice(0, 8) })}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-200">
        {[
          ["create", t("intake.part.create")],
          ["link", t("intake.part.link")],
        ].map(([action, label]) => (
          <label key={action} className="inline-flex items-center gap-2">
            <input
              type="radio"
              name={id("action")}
              checked={row.action === action}
              onChange={() => onChange({ action })}
            />
            {label}
          </label>
        ))}
      </div>

      {row.action === "create" ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label htmlFor={id("name")} className={labelClass}>
              {t("intake.part.name")}
            </label>
            <input
              id={id("name")}
              value={row.name}
              onChange={(e) => onChange({ name: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor={id("sku")} className={labelClass}>
              {t("intake.part.sku")}
            </label>
            <input
              id={id("sku")}
              value={row.sku}
              onChange={(e) => onChange({ sku: e.target.value })}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label htmlFor={id("type")} className={labelClass}>
              {t("intake.part.itemType")}
            </label>
            <select
              id={id("type")}
              value={row.itemType}
              onChange={(e) => onChange({ itemType: e.target.value })}
              className={inputClass}
            >
              {ITEM_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {itemTypeLabel(type.value)}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <LinkedPart row={row} id={id("find")} onChange={onChange} />
      )}

      {showPerParent && (
        <div className="max-w-[10rem]">
          <label htmlFor={id("per-parent")} className={labelClass}>
            {t("intake.part.perParent")}
          </label>
          <input
            id={id("per-parent")}
            type="number"
            min="0"
            step="any"
            value={row.perParent}
            onChange={(e) => onChange({ perParent: e.target.value })}
            className={inputClass}
          />
          <p className="text-xs text-gray-500 mt-1">{t("intake.part.spareHint")}</p>
        </div>
      )}
    </div>
  );
}
