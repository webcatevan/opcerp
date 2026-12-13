/**
 * SubComponentWizardInline - Inline form for creating a new component and adding it to BOM.
 * Shown within the BOM builder section of the Item Creation Wizard.
 */
import { useI18n } from "../../hooks/useI18n";

export default function SubComponentWizardInline({
  subComponent,
  setSubComponent,
  loading,
  onSave,
  onCancel,
}) {
  const { t } = useI18n();

  return (
    <div className="bg-purple-900/20 border border-purple-500/30 rounded-lg p-4 mb-3 space-y-3" data-zh-skip>
      <div className="flex justify-between items-center">
        <span className="text-purple-400 font-medium text-sm">
          {t("orders.wizard.sub.title")}
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="text-gray-400 hover:text-white text-xs"
        >
          {t("orders.wizard.cancel")}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-gray-400 mb-1">
            {t("orders.wizard.sub.name")}
          </label>
          <input
            type="text"
            value={subComponent.name}
            onChange={(e) =>
              setSubComponent({
                ...subComponent,
                name: e.target.value,
              })
            }
            placeholder={t("orders.wizard.sub.namePlaceholder")}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">
            {t("orders.wizard.sub.sku")}
          </label>
          <input
            type="text"
            value={subComponent.sku}
            onChange={(e) =>
              setSubComponent({
                ...subComponent,
                sku: e.target.value.toUpperCase(),
              })
            }
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-white text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">
            {t("orders.wizard.sub.unitCost")}
          </label>
          <input
            type="number"
            step="0.01"
            value={subComponent.standard_cost || ""}
            onChange={(e) =>
              setSubComponent({
                ...subComponent,
                standard_cost:
                  parseFloat(e.target.value) || null,
              })
            }
            placeholder="0.00"
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">
            {t("items.wizard.unit")}
          </label>
          <input
            type="text"
            value={subComponent.unit}
            onChange={(e) =>
              setSubComponent({
                ...subComponent,
                unit: e.target.value.toUpperCase(),
              })
            }
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-white text-sm"
          />
        </div>
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onSave}
          disabled={loading || !subComponent.name}
          className="px-3 py-1.5 bg-purple-600 text-white text-sm rounded hover:bg-purple-500 disabled:opacity-50"
        >
          {loading
            ? t("orders.wizard.sub.creating")
            : t("orders.wizard.sub.createAndAdd")}
        </button>
      </div>
    </div>
  );
}
