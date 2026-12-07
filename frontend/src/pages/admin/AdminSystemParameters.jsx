import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../components/Toast";
import Modal from "../../components/Modal";
import CategoryModal from "../../components/items/CategoryModal";
import ConfirmDialog from "../../components/ConfirmDialog";

const SECTIONS = [
  { id: "categories", label: "Item Categories" },
  { id: "material-types", label: "Material Types" },
  { id: "units", label: "Units of Measure" },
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
      toast.error(err.message || "加载系统参数失败");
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
      toast.error("请填写编码、名称和基材");
      return;
    }
    setSaving(true);
    try {
      const body = typePayload(typeForm);
      if (editing) {
        await api.put(`/api/v1/admin/material-types/${editing.code}`, body);
        toast.success("物料类型已更新");
      } else {
        await api.post("/api/v1/admin/material-types", body);
        toast.success("物料类型已创建");
      }
      setShowTypeForm(false);
      await load();
    } catch (err) {
      toast.error(err.message || "保存物料类型失败");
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
      toast.success(row.active ? "已停用" : "已启用");
      await load();
    } catch (err) {
      toast.error(err.message || "更新状态失败");
    } finally {
      setSaving(false);
    }
  }

  async function saveUnit() {
    if (!unitForm.code.trim() || !unitForm.name.trim()) {
      toast.error("请填写单位编码和名称");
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
      toast.success("计量单位已创建");
      setShowUnitForm(false);
      setUnitForm(EMPTY_UNIT);
      await load();
    } catch (err) {
      toast.error(err.message || "创建计量单位失败");
    } finally {
      setSaving(false);
    }
  }

  async function saveCategory(catData) {
    setSaving(true);
    try {
      if (editingCategory) {
        await api.patch(`/api/v1/items/categories/${editingCategory.id}`, catData);
        toast.success("分类已更新");
      } else {
        await api.post(`/api/v1/items/categories`, catData);
        toast.success("分类已创建");
      }
      setShowCategoryModal(false);
      setEditingCategory(null);
      await load();
    } catch (err) {
      toast.error(err.message || "保存分类失败");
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
      toast.success("分类已删除");
      setCategoryToDelete(null);
      await load();
    } catch (err) {
      toast.error(err.message || "删除分类失败");
    } finally {
      setSaving(false);
    }
  }

  const parentNameById = Object.fromEntries(
    categories.map((c) => [c.id, `${c.code} - ${c.name}`]),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">System Parameters</h1>
        <p className="text-gray-400 mt-1">
          Lookup values used across the system, including item categories, material types, and units.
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
              {item.label}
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
        title="Delete Category"
        message={`Delete category "${categoryToDelete?.name}"? Items in this category will become uncategorized.`}
        confirmLabel="Delete"
        confirmVariant="danger"
        isLoading={saving}
        onConfirm={confirmDeleteCategory}
        onCancel={() => setCategoryToDelete(null)}
      />

      <Modal
        isOpen={showTypeForm}
        onClose={() => setShowTypeForm(false)}
        title={editing ? "Edit Material Type" : "Add Material Type"}
        className="w-full max-w-lg"
      >
        <div className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">
            {editing ? "Edit Material Type" : "Add Material Type"}
          </h2>
          <Field label="Code">
            <input
              value={typeForm.code}
              disabled={!!editing}
              onChange={(e) => setTypeForm({ ...typeForm, code: e.target.value })}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              placeholder="PLA_BASIC"
            />
          </Field>
          <Field label="Name">
            <input
              value={typeForm.name}
              onChange={(e) => setTypeForm({ ...typeForm, name: e.target.value })}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              placeholder="PLA Basic"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Base Material">
              <input
                value={typeForm.base_material}
                onChange={(e) => setTypeForm({ ...typeForm, base_material: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="PLA"
              />
            </Field>
            <Field label="Display Order">
              <input
                type="number"
                value={typeForm.display_order}
                onChange={(e) => setTypeForm({ ...typeForm, display_order: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              />
            </Field>
            <Field label="Density (g/cm3)">
              <input
                type="number"
                step="0.01"
                value={typeForm.density}
                onChange={(e) => setTypeForm({ ...typeForm, density: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              />
            </Field>
            <Field label="Price per kg">
              <input
                type="number"
                step="0.01"
                value={typeForm.base_price_per_kg}
                onChange={(e) => setTypeForm({ ...typeForm, base_price_per_kg: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              />
            </Field>
          </div>
          <Field label="Filament Diameter">
            <select
              value={typeForm.filament_diameter}
              onChange={(e) => setTypeForm({ ...typeForm, filament_diameter: e.target.value })}
              className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
            >
              <option value="1.75">1.75 mm</option>
              <option value="2.85">2.85 mm</option>
            </select>
          </Field>
          <Field label="Description">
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
            Requires enclosure
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input
              type="checkbox"
              checked={typeForm.is_customer_visible}
              onChange={(e) => setTypeForm({ ...typeForm, is_customer_visible: e.target.checked })}
            />
            Visible to customers
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input
              type="checkbox"
              checked={typeForm.active}
              onChange={(e) => setTypeForm({ ...typeForm, active: e.target.checked })}
            />
            Active
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowTypeForm(false)}
              className="px-4 py-2 bg-gray-700 text-white rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveType}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={showUnitForm}
        onClose={() => setShowUnitForm(false)}
        title="Add Unit"
        className="w-full max-w-lg"
      >
        <div className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">Add Unit</h2>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Code">
              <input
                value={unitForm.code}
                onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="KG"
              />
            </Field>
            <Field label="Name">
              <input
                value={unitForm.name}
                onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="Kilogram"
              />
            </Field>
            <Field label="Symbol">
              <input
                value={unitForm.symbol}
                onChange={(e) => setUnitForm({ ...unitForm, symbol: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="kg"
              />
            </Field>
            <Field label="Class">
              <select
                value={unitForm.uom_class}
                onChange={(e) => setUnitForm({ ...unitForm, uom_class: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              >
                <option value="quantity">Quantity</option>
                <option value="weight">Weight</option>
                <option value="length">Length</option>
                <option value="time">Time</option>
              </select>
            </Field>
            <Field label="Factor to base unit">
              <input
                type="number"
                step="0.0001"
                value={unitForm.to_base_factor}
                onChange={(e) => setUnitForm({ ...unitForm, to_base_factor: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
              />
            </Field>
            <Field label="Base unit code">
              <input
                value={unitForm.base_unit_code}
                onChange={(e) => setUnitForm({ ...unitForm, base_unit_code: e.target.value })}
                className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-white"
                placeholder="Optional"
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowUnitForm(false)}
              className="px-4 py-2 bg-gray-700 text-white rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={saveUnit}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
            >
              Save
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
  const sorted = [...categories].sort((a, b) => {
    const order = (a.sort_order ?? 0) - (b.sort_order ?? 0);
    if (order !== 0) return order;
    return String(a.code).localeCompare(String(b.code));
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-400">
          These categories appear in the Items sidebar filter and on item forms.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
        >
          Add Category
        </button>
      </div>
      <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-gray-800/50 text-gray-400">
            <tr>
              <th className="px-4 py-3 text-left">Code</th>
              <th className="px-4 py-3 text-left">Name</th>
              <th className="px-4 py-3 text-left">Parent Category</th>
              <th className="px-4 py-3 text-left">Sort Order</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No categories yet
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
                      "None (Top-level)"
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-300">{row.sort_order ?? 0}</td>
                  <td className="px-4 py-3">
                    <span className={row.is_active ? "text-green-400" : "text-gray-400"}>
                      {row.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button type="button" onClick={() => onEdit(row)} className="text-blue-400">
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onDelete(row)}
                      className="text-red-400 disabled:opacity-50"
                    >
                      Delete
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
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-400">
          These types fill the material type dropdown when creating a material.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
        >
          Add Material Type
        </button>
      </div>
      <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-gray-800/50 text-gray-400">
            <tr>
              <th className="px-4 py-3 text-left">Code</th>
              <th className="px-4 py-3 text-left">Name</th>
              <th className="px-4 py-3 text-left">Base Material</th>
              <th className="px-4 py-3 text-left">Diameter</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {types.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No material types yet
                </td>
              </tr>
            ) : (
              types.map((row) => (
                <tr key={row.id} className={row.active ? "" : "opacity-50"}>
                  <td className="px-4 py-3 text-white font-mono">{row.code}</td>
                  <td className="px-4 py-3 text-white">{row.name}</td>
                  <td className="px-4 py-3 text-gray-300">{row.base_material}</td>
                  <td className="px-4 py-3 text-gray-300">{row.filament_diameter} mm</td>
                  <td className="px-4 py-3">
                    <span className={row.active ? "text-green-400" : "text-gray-400"}>
                      {row.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-3">
                    <button type="button" onClick={() => onEdit(row)} className="text-blue-400">
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onToggle(row)}
                      className="text-gray-300 disabled:opacity-50"
                    >
                      {row.active ? "Deactivate" : "Activate"}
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
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-400">
          Units used on items, bills of materials, and inventory.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="shrink-0 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
        >
          Add Unit
        </button>
      </div>
      <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="bg-gray-800/50 text-gray-400">
            <tr>
              <th className="px-4 py-3 text-left">Code</th>
              <th className="px-4 py-3 text-left">Name</th>
              <th className="px-4 py-3 text-left">Symbol</th>
              <th className="px-4 py-3 text-left">Class</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {units.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-gray-500">
                  No units yet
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
