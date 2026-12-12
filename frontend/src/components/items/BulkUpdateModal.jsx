/**
 * BulkUpdateModal - Form for bulk updating category/type/procurement/status on selected items.
 */
import { useState } from "react";
import Modal from "../Modal";
import { useI18n } from "../../hooks/useI18n";

const ITEM_TYPES = [
  { value: "finished_good", labelKey: "items.type.finished_good" },
  { value: "component", labelKey: "items.type.component" },
  { value: "material", labelKey: "items.type.material" },
  { value: "packaging", labelKey: "items.type.packaging" },
  { value: "supply", labelKey: "items.type.supply" },
  { value: "service", labelKey: "items.type.service" },
];

export default function BulkUpdateModal({
  categories,
  selectedCount,
  onSave,
  onClose,
}) {
  const { t } = useI18n();
  const [categoryId, setCategoryId] = useState("");
  const [itemType, setItemType] = useState("");
  const [procurementType, setProcurementType] = useState("");
  const [active, setActive] = useState("");

  const handleSubmit = () => {
    const updateData = {};
    if (categoryId) updateData.category_id = parseInt(categoryId);
    if (itemType) updateData.item_type = itemType;
    if (procurementType) updateData.procurement_type = procurementType;
    if (active !== "") updateData.is_active = active === "true";
    onSave(updateData);
  };

  const hasChanges = categoryId || itemType || procurementType || active !== "";

  return (
    <Modal isOpen={true} onClose={onClose} title={t("items.bulk.title")} className="w-full max-w-md">
      <div className="p-6 space-y-4" data-zh-skip>
        <p className="text-gray-400 text-sm">
          {t("items.bulk.hint", { count: selectedCount })}
        </p>

        <div>
          <label className="block text-sm text-gray-400 mb-1">{t("items.bulk.category")}</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
          >
            <option value="">{t("items.bulk.noChange")}</option>
            {categories
              .filter((c) => c.is_active)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">{t("items.bulk.itemType")}</label>
          <select
            value={itemType}
            onChange={(e) => setItemType(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
          >
            <option value="">{t("items.bulk.noChange")}</option>
            {ITEM_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {t(type.labelKey)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">
            {t("items.bulk.procurement")}
          </label>
          <select
            value={procurementType}
            onChange={(e) => setProcurementType(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
          >
            <option value="">{t("items.bulk.noChange")}</option>
            <option value="buy">{t("items.bulk.buy")}</option>
            <option value="make">{t("items.bulk.make")}</option>
            <option value="make_or_buy">{t("items.bulk.makeOrBuy")}</option>
          </select>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">{t("items.bulk.status")}</label>
          <select
            value={active}
            onChange={(e) => setActive(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
          >
            <option value="">{t("items.bulk.noChange")}</option>
            <option value="true">{t("items.bulk.active")}</option>
            <option value="false">{t("items.bulk.inactive")}</option>
          </select>
        </div>

        <div className="flex gap-3 pt-2">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
          >
            {t("items.bulk.cancel")}
          </button>
          <button
            onClick={handleSubmit}
            disabled={!hasChanges}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {t("items.bulk.submit")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
