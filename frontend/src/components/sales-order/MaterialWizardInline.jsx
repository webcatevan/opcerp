/**
 * MaterialWizardInline - Inline form for adding filament/material to inventory and BOM.
 * Shown within the BOM builder section of the Item Creation Wizard.
 */
import { useI18n } from "../../hooks/useI18n";

export default function MaterialWizardInline({
  newMaterial,
  setNewMaterial,
  materialTypes,
  allColors,
  loading,
  onFetchColors,
  onCreateMaterial,
  onCancel,
}) {
  const { t } = useI18n();

  return (
    <div className="bg-pink-900/20 border border-pink-500/30 rounded-lg p-4 mb-3 space-y-3" data-zh-skip>
      <div className="flex justify-between items-center">
        <span className="text-pink-400 font-medium text-sm">
          {t("orders.wizard.material.title")}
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
            {t("orders.wizard.material.typeRequired")}
          </label>
          <select
            value={newMaterial.material_type_code}
            onChange={(e) => {
              const code = e.target.value;
              setNewMaterial({
                ...newMaterial,
                material_type_code: code,
                color_code: "",
              });
              onFetchColors(code);
            }}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-white text-sm"
          >
            <option value="">{t("orders.wizard.material.selectMaterial")}</option>
            {materialTypes.map((mt) => (
              <option key={mt.code} value={mt.code} data-zh-skip>
                {mt.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">
            {t("orders.wizard.material.colorRequired")}
          </label>
          <select
            value={newMaterial.color_code}
            onChange={(e) =>
              setNewMaterial({
                ...newMaterial,
                color_code: e.target.value,
              })
            }
            disabled={!newMaterial.material_type_code}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-white text-sm disabled:opacity-50"
          >
            <option value="">
              {newMaterial.material_type_code
                ? t("orders.wizard.material.selectColor")
                : t("orders.wizard.material.selectMaterialFirst")}
            </option>
            {allColors.map((c) => (
              <option key={c.code} value={c.code} data-zh-skip>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">
            {t("orders.wizard.material.quantityKg")}
          </label>
          <input
            type="number"
            step="0.1"
            value={newMaterial.quantity_kg}
            onChange={(e) =>
              setNewMaterial({
                ...newMaterial,
                quantity_kg:
                  parseFloat(e.target.value) || 1.0,
              })
            }
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">
            {t("orders.wizard.material.costPerKg")}
          </label>
          <input
            type="number"
            step="0.01"
            value={newMaterial.cost_per_kg || ""}
            onChange={(e) =>
              setNewMaterial({
                ...newMaterial,
                cost_per_kg:
                  parseFloat(e.target.value) || null,
              })
            }
            placeholder={t("orders.wizard.material.costPlaceholder")}
            className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-1.5 text-white text-sm"
          />
        </div>
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onCreateMaterial}
          disabled={
            loading ||
            !newMaterial.material_type_code ||
            !newMaterial.color_code
          }
          className="px-3 py-1.5 bg-pink-600 text-white text-sm rounded hover:bg-pink-500 disabled:opacity-50"
        >
          {loading
            ? t("orders.wizard.material.creating")
            : t("orders.wizard.material.addToBom")}
        </button>
      </div>
    </div>
  );
}
