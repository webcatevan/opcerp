import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../components/Toast";
import Modal from "../../components/Modal";
import CategoryModal from "../../components/items/CategoryModal";
import ConfirmDialog from "../../components/ConfirmDialog";
import AssistantToolsSection from "../../components/settings/AssistantToolsSection";
import { useI18n } from "../../hooks/useI18n";

const SECTIONS = [
  { id: "categories", labelKey: "systemParams.tab.categories" },
  { id: "material-types", labelKey: "systemParams.tab.materialTypes" },
  { id: "units", labelKey: "systemParams.tab.units" },
  { id: "assistant-apis", labelKey: "systemParams.tab.assistantApis" },
];

const VALID_TABS = new Set(SECTIONS.map((s) => s.id));

const EMPTY_TYPE = {
  code: "",
  name: "",
  base_material: "",
  description: "",
  density: "1.24",
  base_price_per_kg: "0",
  filament_diameter: "1.75",
  requires_enclosure: false,
  is_customer_visible: true,
  display_order: "100",
  active: true,
};

const EMPTY_UNIT = {
  code: "",
  name: "",
  symbol: "",
  uom_class: "quantity",
  to_base_factor: "1",
  base_unit_code: "",
};

function typePayload(form) {
  return {
    code: form.code,
    name: form.name.trim(),
    base_material: form.base_material.trim(),
    description: form.description.trim() || null,
    density: Number(form.density),
    base_price_per_kg: Number(form.base_price_per_kg),
    filament_diameter: Number(form.filament_diameter),
    requires_enclosure: form.requires_enclosure,
    is_customer_visible: form.is_customer_visible,
    display_order: Number(form.display_order) || 0,
    active: form.active,
  };
}

export default function AdminSystemParameters() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = searchParams.get("tab");
  const [section, setSection] = useState(
    VALID_TABS.has(tabFromUrl) ? tabFromUrl : "categories",
  );
  const [types, setTypes] = useState([]);
  const [units, setUnits] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [showTypeForm, setShowTypeForm] = useState(false);
  const [showUnitForm, setShowUnitForm] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryToDelete, setCategoryToDelete] = useState(null);
  const [typeForm, setTypeForm] = useState(EMPTY_TYPE);
  const [unitForm, setUnitForm] = useState(EMPTY_UNIT);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [typeRows, unitRows, categoryRows] = await Promise.all([
        api.get("/api/v1/admin/material-types"),
        api.get("/api/v1/admin/uom/?active_only=false"),
        api.get("/api/v1/items/categories?include_inactive=true"),
      ]);
      setTypes(typeRows || []);
      setUnits(unitRows || []);
      setCategories(categoryRows || []);
    } catch (err) {
      toast.error(err.message || t("systemParams.toast.loadFailed"));
    } finally {
      setLoading(false);
    }
    // toast is stable from ToastProvider; omit it so a toast does not re-fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (VALID_TABS.has(tabFromUrl) && tabFromUrl !== section) {
      setSection(tabFromUrl);
    }
    // Only sync when the URL tab changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabFromUrl]);

  function selectSection(id) {
    setSection(id);
    setSearchParams({ tab: id }, { replace: true });
  }

  function openCreateType() {
    setEditing(null);
    setTypeForm(EMPTY_TYPE);
    setShowTypeForm(true);
  }

  function openEditType(row) {
    setEditing(row);
    setTypeForm({
      code: row.code,
      name: row.name,
      base_material: row.base_material,
      description: row.description || "",
      density: String(row.density),
      base_price_per_kg: String(row.base_price_per_kg),
      filament_diameter: String(row.filament_diameter),
      requires_enclosure: row.requires_enclosure,
      is_customer_visible: row.is_customer_visible,
      display_order: String(row.display_order ?? 100),
      active: row.active,
    });
    setShowTypeForm(true);
  }

  async function saveType() {
    if (!typeForm.name.trim() || !typeForm.base_material.trim() || (!editing && !typeForm.code.trim())) {
      toast.error(t("systemParams.toast.typeRequired"));
      return;
    }
    setSaving(true);
    try {
      const body = typePayload(typeForm);
      if (editing) {
        await api.put(`/api/v1/admin/material-types/${editing.code}`, body);
        toast.success(t("systemParams.toast.typeUpdated"));
      } else {
        await api.post("/api/v1/admin/material-types", body);
        toast.success(t("systemParams.toast.typeCreated"));
      }
      setShowTypeForm(false);
      await load();
    } catch (err) {
      toast.error(err.message || t("systemParams.toast.typeSaveFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleType(row) {
    setSaving(true);
    try {
      await api.put(`/api/v1/admin/material-types/${row.code}`, {
        ...row,
        description: row.description || null,
        active: !row.active,
      });
      toast.success(row.active ? t("systemParams.toast.deactivated") : t("systemParams.toast.activated"));
      await load();
    } catch (err) {
      toast.error(err.message || t("systemParams.toast.statusFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function saveUnit() {
    if (!unitForm.code.trim() || !unitForm.name.trim()) {
      toast.error(t("systemParams.toast.unitRequired"));
      return;
    }
    setSaving(true);
    try {
      await api.post("/api/v1/admin/uom/", {
        code: unitForm.code.trim(),
        name: unitForm.name.trim(),
        symbol: unitForm.symbol.trim() || null,
        uom_class: unitForm.uom_class,
        to_base_factor: Number(unitForm.to_base_factor) || 1,
        base_unit_code: unitForm.base_unit_code.trim() || null,
      });
      toast.success(t("systemParams.toast.unitCreated"));
      setShowUnitForm(false);
      setUnitForm(EMPTY_UNIT);
      await load();
    } catch (err) {
      toast.error(err.message || t("systemParams.toast.unitCreateFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function saveCategory(catData) {
    setSaving(true);
    try {
      if (editingCategory) {
        await api.patch(`/api/v1/items/categories/${editingCategory.id}`, catData);
        toast.success(t("systemParams.toast.categoryUpdated"));
      } else {
        await api.post(`/api/v1/items/categories`, catData);
        toast.success(t("systemParams.toast.categoryCreated"));
      }
      setShowCategoryModal(false);
      setEditingCategory(null);
      await load();
    } catch (err) {
      toast.error(err.message || t("systemParams.toast.categorySaveFailed"));
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteCategory() {
    if (!categoryToDelete) return;
    setSaving(true);
    try {
      await api.del(`/api/v1/items/categories/${categoryToDelete.id}`);
      toast.success(t("systemParams.toast.categoryDeleted"));
      setCategoryToDelete(null);
      await load();
    } catch (err) {
      toast.error(err.message || t("systemParams.toast.categoryDeleteFailed"));
    } finally {
      setSaving(false);
    }
  }

  const parentNameById = Object.fromEntries(
    categories.map((c) => [c.id, `${c.code} - ${c.name}`]),
  );

  return (
    <div className="space-y-6" data-zh-skip>
      <div>
        <h1 className="text-2xl font-bold text-white">{t("systemParams.title")}</h1>
        <p className="text-gray-400 mt-1">
          {t("systemParams.subtitle")}
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="md:w-52 shrink-0 flex md:flex-col gap-2">
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectSection(item.id)}
              className={`text-left px-3 py-2 rounded-lg text-sm ${
                section === item.id
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-300 hover:bg-gray-700"
              }`}
            >
              {t(item.labelKey)}
            </button>
          ))}
        </div>

        <div className="flex-1 min-w-0">
          {loading ? (
            <div className="flex items-center justify-center h-40">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
            </div>
          ) : section === "categories" ? (
            <CategorySection
              categories={categories}
              parentNameById={parentNameById}
              saving={saving}
              onAdd={() => {
                setEditingCategory(null);
                setShowCategoryModal(true);
              }}
              onEdit={(row) => {
                setEditingCategory(row);
                setShowCategoryModal(true);
              }}
              onDelete={setCategoryToDelete}
            />
          ) : section === "material-types" ? (
            <MaterialTypeSection
              types={types}
              saving={saving}
              onAdd={openCreateType}
              onEdit={openEditType}
              onToggle={toggleType}
            />
          ) : section === "assistant-apis" ? (
            <AssistantToolsSection />
          ) : (
            <UnitSection
              units={units}
              onAdd={() => {
                setUnitForm(EMPTY_UNIT);
                setShowUnitForm(true);
              }}
            />
          )}
        </div>
      </div>

      {showCategoryModal && (
        <CategoryModal
          category={editingCategory}
          categories={categories}
          onSave={saveCategory}
          onClose={() => {
            if (saving) return;
            setShowCategoryModal(false);
            setEditingCategory(null);
          }}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(categoryToDelete)}
        title={t("systemParams.confirm.deleteTitle")}
        message={t("systemParams.confirm.deleteMessage", { name: categoryToDelete?.name || "" })}
        confirmLabel={t("systemParams.confirm.delete")}
        confirmVariant="danger"
        isLoading={saving}
        onConfirm={confirmDeleteCategory}
        onCancel={() => setCategoryToDelete(null)}
      />

      <Modal
        isOpen={showTypeForm}
        onClose={() => setShowTypeForm(false)}
        title={editing ? t("systemParams.type.editTitle") : t("systemParams.type.addTitle")}
        className="w-full max-w-lg"
      >
        <div className="p-6 space-y-4" data-zh-skip>
          <h2 className="text-lg font-semibold text-white">
            {editing ? t("systemParams.type.editTitle") : t("systemParams.type.addTitle")}
          </h2>
          <Field label={t("systemParams.field.code")}>
            <input
              value={typeForm.code}
              disabled={!!editing}
              onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value })}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              placeholder="PLA_BASIC"
            />
          </Field>
          <Field label={t("systemParams.field.name")}>
            <input
              value={typeForm.name}
              onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              placeholder="PLA Basic"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label={t("systemParams.field.baseMaterial")}>
              <input
                value={typeForm.base_material}
                onChange={(e) => setTypeForm({ ...typeForm, base_material: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="PLA"
              />
            </Field>
            <Field label={t("systemParams.field.displayOrder")}>
              <input
                type="number"
                value={typeForm.display_order}
                onChange={(e) => setTypeForm({ ...typeForm, display_order: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              />
            </Field>
            <Field label={t("systemParams.field.density")}>
              <input
                type="number"
                step="0.01"
                value={typeForm.density}
                onChange={(e) => setTypeForm({ ...typeForm, density: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              />
            </Field>
            <Field label={t("systemParams.field.pricePerKg")}>
              <input
                type="number"
                step="0.01"
                value={typeForm.base_price_per_kg}
                onChange={(e) => setTypeForm({ ...typeForm, base_price_per_kg: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              />
            </Field>
          </div>
          <Field label={t("systemParams.field.filamentDiameter")}>
            <select
              value={typeForm.filament_diameter}
              onChange={(e) => setTypeForm({ ...typeForm, filament_diameter: e.target.value })}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
            >
              <option value="1.75">1.75 mm</option>
              <option value="2.85">2.85 mm</option>
            </select>
          </Field>
          <Field label={t("systemParams.field.description")}>
            <input
              value={typeForm.description}
              onChange={(e) => setTypeForm({ ...typeForm, description: e.target.value })}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input
              type="checkbox"
              checked={typeForm.requires_enclosure}
              onChange={(e) => setTypeForm({ ...typeForm, requires_enclosure: e.target.checked })}
            />
            {t("systemParams.field.requiresEnclosure")}
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input
              type="checkbox"
              checked={typeForm.is_customer_visible}
              onChange={(e) => setTypeForm({ ...typeForm, is_customer_visible: e.target.checked })}
            />
            {t("systemParams.field.visibleToCustomers")}
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input
              type="checkbox"
              checked={typeForm.active}
              onChange={(e) => setTypeForm({ ...typeForm, active: e.target.checked })}
            />
            {t("systemParams.field.active")}
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowTypeForm(false)}
              className="px-4 py-2 bg-gray-700 text-white rounded-lg"
            >
              {t("systemParams.action.cancel")}
            </button>
            <button
              type="button"
              onClick={saveType}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
            >
              {t("systemParams.action.save")}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={showUnitForm}
        onClose={() => setShowUnitForm(false)}
        title={t("systemParams.unit.addTitle")}
        className="w-full max-w-lg"
      >
        <div className="p-6 space-y-4" data-zh-skip>
          <h2 className="text-lg font-semibold text-white">{t("systemParams.unit.addTitle")}</h2>
          <div className="grid grid-cols-2 gap-4">
            <Field label={t("systemParams.field.code")}>
              <input
                value={unitForm.code}
                onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="KG"
              />
            </Field>
            <Field label={t("systemParams.field.name")}>
              <input
                value={unitForm.name}
                onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="Kilogram"
              />
            </Field>
            <Field label={t("systemParams.field.symbol")}>
              <input
                value={unitForm.symbol}
                onChange={(e) => setUnitForm({ ...unitForm, symbol: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="kg"
              />
            </Field>
            <Field label={t("systemParams.field.class")}>
              <select
                value={unitForm.uom_class}
                onChange={(e) => setUnitForm({ ...unitForm, uom_class: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              >
                <option value="quantity">{t("systemParams.uom.quantity")}</option>
                <option value="weight">{t("systemParams.uom.weight")}</option>
                <option value="length">{t("systemParams.uom.length")}</option>
                <option value="time">{t("systemParams.uom.time")}</option>
              </select>
            </Field>
            <Field label={t("systemParams.field.factorToBase")}>
              <input
                type="number"
                step="0.0001"
                value={unitForm.to_base_factor}
                onChange={(e) => setUnitForm({ ...unitForm, to_base_factor: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              />
            </Field>
            <Field label={t("systemParams.field.baseUnitCode")}>
              <input
                value={unitForm.base_unit_code}
                onChange={(e) => setUnitForm({ ...unitForm, base_unit_code: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder={t("systemParams.field.optional")}
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowUnitForm(false)}
              className="px-4 py-2 bg-gray-700 text-white rounded-lg"
            >
              {t("systemParams.action.cancel")}
            </button>
            <button
              type="button"
              onClick={saveUnit}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
            >
              {t("systemParams.action.save")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block text-sm text-gray-300">
      <span className="block mb-1">{label}</span>
      {children}
    </label>
  );
}

function CategorySection({ categories, parentNameById, saving, onAdd, onEdit, onDelete }) {
  const { t } = useI18n();
  const sorted = [...categories].sort((a, b) => {
    const order = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (order !== 0) return order;
    return String(a.code).localeCompare(String(b.code));
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-400">
          {t("systemParams.categories.hint")}
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
        >
          {t("systemParams.categories.add")}
        </button>
      </div>
      <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-gray-800/50 text-gray-400">
            <tr>
              <th className="px-4 py-3 text-left">{t("systemParams.categories.col.code")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.categories.col.name")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.categories.col.parent")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.categories.col.sort")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.categories.col.status")}</th>
              <th className="px-4 py-3 text-right">{t("systemParams.categories.col.actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  {t("systemParams.categories.empty")}
                </td>
              </tr>
            ) : (
              sorted.map((row) => (
                <tr key={row.id} className={row.is_active ? "" : "opacity-50"}>
                  <td className="px-4 py-3 text-white font-mono" data-zh-skip>
                    {row.code}
                  </td>
                  <td className="px-4 py-3 text-white">{row.name}</td>
                  <td className="px-4 py-3 text-gray-300">
                    {row.parent_id ? (
                      <span data-zh-skip>{parentNameById[row.parent_id] || row.parent_id}</span>
                    ) : (
                      t("systemParams.categories.noParent")
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-300">{row.sort_order ?? 0}</td>
                  <td className="px-4 py-3">
                    <span className={row.is_active ? "text-green-400" : "text-gray-400"}>
                      {row.is_active ? t("systemParams.status.active") : t("systemParams.status.inactive")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button type="button" onClick={() => onEdit(row)} className="text-blue-400">
                      {t("systemParams.action.edit")}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onDelete(row)}
                      className="text-red-400 disabled:opacity-50"
                    >
                      {t("systemParams.action.delete")}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MaterialTypeSection({ types, saving, onAdd, onEdit, onToggle }) {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-400">
          {t("systemParams.types.hint")}
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
        >
          {t("systemParams.types.add")}
        </button>
      </div>
      <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-gray-800/50 text-gray-400">
            <tr>
              <th className="px-4 py-3 text-left">{t("systemParams.types.col.code")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.types.col.name")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.types.col.base")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.types.col.diameter")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.types.col.status")}</th>
              <th className="px-4 py-3 text-right">{t("systemParams.types.col.actions")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {types.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  {t("systemParams.types.empty")}
                </td>
              </tr>
            ) : (
              types.map((row) => (
                <tr key={row.id} className={row.active ? "" : "opacity-50"}>
                  <td className="px-4 py-3 text-white font-mono">{row.code}</td>
                  <td className="px-4 py-3 text-white">{row.name}</td>
                  <td className="px-4 py-3 text-gray-300">{row.base_material}</td>
                  <td className="px-4 py-3 text-gray-300">{t("systemParams.types.diameterMm", { value: row.filament_diameter })}</td>
                  <td className="px-4 py-3">
                    <span className={row.active ? "text-green-400" : "text-gray-400"}>
                      {row.active ? t("systemParams.status.active") : t("systemParams.status.inactive")}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button type="button" onClick={() => onEdit(row)} className="text-blue-400">
                      {t("systemParams.action.edit")}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onToggle(row)}
                      className="text-gray-300 disabled:opacity-50"
                    >
                      {row.active ? t("systemParams.action.deactivate") : t("systemParams.action.activate")}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UnitSection({ units, onAdd }) {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-400">
          {t("systemParams.units.hint")}
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
        >
          {t("systemParams.units.add")}
        </button>
      </div>
      <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-gray-800/50 text-gray-400">
            <tr>
              <th className="px-4 py-3 text-left">{t("systemParams.units.col.code")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.units.col.name")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.units.col.symbol")}</th>
              <th className="px-4 py-3 text-left">{t("systemParams.units.col.class")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {units.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                  {t("systemParams.units.empty")}
                </td>
              </tr>
            ) : (
              units.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 text-white font-mono">{row.code}</td>
                  <td className="px-4 py-3 text-white">{row.name}</td>
                  <td className="px-4 py-3 text-gray-300">{row.symbol || "—"}</td>
                  <td className="px-4 py-3 text-gray-300">{row.uom_class}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
