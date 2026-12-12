import { useCallback, useEffect, useMemo, useState } from "react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../components/Toast";
import { useI18n } from "../../hooks/useI18n";
import Modal from "../../components/Modal";

const CATEGORY_VALUES = [
  "printer",
  "soldering",
  "metering",
  "hand_tool",
  "esd",
  "storage",
  "lighting",
  "other",
];

const PRIORITY_VALUES = ["required", "recommended", "optional"];
const STATUS_VALUES = ["in_service", "spare", "maintenance", "retired"];

const EMPTY = {
  code: "",
  name: "",
  category: "other",
  spec: "",
  quantity: "1",
  unit_cost: "",
  priority: "optional",
  purchase_channel: "",
  location: "",
  serial_number: "",
  status: "in_service",
  purchase_date: "",
  notes: "",
  active: true,
  display_order: "100",
};

function toPayload(form, includeCode) {
  const payload = {
    name: form.name.trim(),
    category: form.category,
    spec: form.spec.trim() || null,
    quantity: Number(form.quantity) || 1,
    unit_cost: form.unit_cost === "" ? null : Number(form.unit_cost),
    priority: form.priority,
    purchase_channel: form.purchase_channel.trim() || null,
    location: form.location.trim() || null,
    serial_number: form.serial_number.trim() || null,
    status: form.status,
    purchase_date: form.purchase_date || null,
    notes: form.notes.trim() || null,
    active: form.active,
    display_order: Number(form.display_order) || 0,
  };
  if (includeCode) payload.code = form.code.trim();
  return payload;
}

export default function AdminEquipment() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const categoryLabel = (value) => t(`equipment.category.${value}`);
  const priorityLabel = (value) => t(`equipment.priority.${value}`);
  const statusLabel = (value) => t(`equipment.status.${value}`);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (categoryFilter) params.set("category", categoryFilter);
      if (statusFilter) params.set("status", statusFilter);
      const qs = params.toString();
      const data = await api.get(`/api/v1/admin/equipment${qs ? `?${qs}` : ""}`);
      setRows(data || []);
    } catch (err) {
      toast.error(err.message || t("equipment.toast.loadFailed"));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, categoryFilter, statusFilter, t]);

  useEffect(() => {
    load();
  }, [load]);

  const totals = useMemo(() => {
    const qty = rows.reduce((sum, r) => sum + (r.quantity || 0), 0);
    const amount = rows.reduce(
      (sum, r) => sum + (r.unit_cost != null ? Number(r.unit_cost) * (r.quantity || 0) : 0),
      0,
    );
    return { qty, amount };
  }, [rows]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setShowForm(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      code: row.code,
      name: row.name,
      category: row.category,
      spec: row.spec || "",
      quantity: String(row.quantity ?? 1),
      unit_cost: row.unit_cost == null ? "" : String(row.unit_cost),
      priority: row.priority || "optional",
      purchase_channel: row.purchase_channel || "",
      location: row.location || "",
      serial_number: row.serial_number || "",
      status: row.status || "in_service",
      purchase_date: row.purchase_date || "",
      notes: row.notes || "",
      active: row.active,
      display_order: String(row.display_order ?? 100),
    });
    setShowForm(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error(t("equipment.toast.nameRequired"));
      return;
    }
    if (!editing && !form.code.trim()) {
      toast.error(t("equipment.toast.codeRequired"));
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/api/v1/admin/equipment/${editing.code}`, toPayload(form, false));
        toast.success(t("equipment.toast.updated"));
      } else {
        await api.post("/api/v1/admin/equipment", toPayload(form, true));
        toast.success(t("equipment.toast.created"));
      }
      setShowForm(false);
      await load();
    } catch (err) {
      toast.error(err.message || t("equipment.toast.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(row) {
    try {
      await api.put(`/api/v1/admin/equipment/${row.code}`, {
        name: row.name,
        category: row.category,
        spec: row.spec,
        quantity: row.quantity,
        unit_cost: row.unit_cost,
        priority: row.priority,
        purchase_channel: row.purchase_channel,
        location: row.location,
        serial_number: row.serial_number,
        status: row.status,
        purchase_date: row.purchase_date,
        notes: row.notes,
        active: !row.active,
        display_order: row.display_order,
      });
      toast.success(row.active ? t("equipment.toast.deactivated") : t("equipment.toast.activated"));
      await load();
    } catch (err) {
      toast.error(err.message || t("equipment.toast.statusFailed"));
    }
  }

  return (
    <div className="space-y-6" data-zh-skip>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("equipment.title")}</h1>
          <p className="text-gray-400 mt-1">
            {t("equipment.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
        >
          {t("equipment.create")}
        </button>
      </div>

      <div className="bg-gray-800 rounded-lg p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-gray-400 mb-1">{t("equipment.filter.category")}</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
          >
            <option value="">{t("equipment.filter.all")}</option>
            {CATEGORY_VALUES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">{t("equipment.filter.status")}</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
          >
            <option value="">{t("equipment.filter.all")}</option>
            {STATUS_VALUES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <div className="text-sm text-gray-400 ml-auto">
          {t("equipment.summary", { count: rows.length, qty: totals.qty })}
          {totals.amount > 0
            ? t("equipment.summary.amount", { amount: totals.amount.toFixed(2) })
            : ""}
        </div>
      </div>

      <div className="bg-gray-800 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-400">{t("equipment.loading")}</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-gray-400">{t("equipment.empty")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-900/60 text-gray-400">
                <tr>
                  <th className="text-left px-4 py-3">{t("equipment.col.code")}</th>
                  <th className="text-left px-4 py-3">{t("equipment.col.name")}</th>
                  <th className="text-left px-4 py-3">{t("equipment.col.category")}</th>
                  <th className="text-left px-4 py-3">{t("equipment.col.spec")}</th>
                  <th className="text-right px-4 py-3">{t("equipment.col.qty")}</th>
                  <th className="text-right px-4 py-3">{t("equipment.col.unitCost")}</th>
                  <th className="text-left px-4 py-3">{t("equipment.col.priority")}</th>
                  <th className="text-left px-4 py-3">{t("equipment.col.status")}</th>
                  <th className="text-left px-4 py-3">{t("equipment.col.location")}</th>
                  <th className="text-right px-4 py-3">{t("equipment.col.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`border-t border-gray-700 ${row.active ? "" : "opacity-50"}`}
                  >
                    <td className="px-4 py-3 text-white font-mono text-xs">{row.code}</td>
                    <td className="px-4 py-3 text-white">{row.name}</td>
                    <td className="px-4 py-3 text-gray-300">{categoryLabel(row.category)}</td>
                    <td className="px-4 py-3 text-gray-400 max-w-xs truncate" title={row.spec || ""}>
                      {row.spec || "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-white">{row.quantity}</td>
                    <td className="px-4 py-3 text-right text-gray-300">
                      {row.unit_cost == null ? "—" : `¥${Number(row.unit_cost).toFixed(2)}`}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{priorityLabel(row.priority)}</td>
                    <td className="px-4 py-3 text-gray-300">{statusLabel(row.status)}</td>
                    <td className="px-4 py-3 text-gray-400">{row.location || "—"}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="text-blue-400 hover:underline mr-3"
                      >
                        {t("equipment.action.edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(row)}
                        className="text-gray-400 hover:text-white"
                      >
                        {row.active
                          ? t("equipment.action.deactivate")
                          : t("equipment.action.activate")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={showForm}
        onClose={() => !saving && setShowForm(false)}
        title={editing ? t("equipment.modal.edit") : t("equipment.modal.create")}
        className="w-full max-w-2xl"
        disableClose={saving}
      >
        <form onSubmit={handleSave} className="p-6 space-y-4" data-zh-skip>
          <h2 className="text-lg font-semibold text-white">
            {editing ? t("equipment.modal.edit") : t("equipment.modal.create")}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.code")}</label>
              <input
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
                disabled={Boolean(editing)}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white disabled:opacity-60"
                placeholder="EQ-TOOL-01"
                required
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.name")}</label>
              <input
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                required
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.category")}</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              >
                {CATEGORY_VALUES.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.status")}</label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              >
                {STATUS_VALUES.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.spec")}</label>
              <input
                value={form.spec}
                onChange={(e) => setForm((p) => ({ ...p, spec: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.qty")}</label>
              <input
                type="number"
                min="1"
                value={form.quantity}
                onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.unitCost")}</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.unit_cost}
                onChange={(e) => setForm((p) => ({ ...p, unit_cost: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.priority")}</label>
              <select
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              >
                {PRIORITY_VALUES.map((p) => (
                  <option key={p} value={p}>
                    {priorityLabel(p)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.channel")}</label>
              <input
                value={form.purchase_channel}
                onChange={(e) => setForm((p) => ({ ...p, purchase_channel: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.location")}</label>
              <input
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.serial")}</label>
              <input
                value={form.serial_number}
                onChange={(e) => setForm((p) => ({ ...p, serial_number: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.purchaseDate")}</label>
              <input
                type="date"
                value={form.purchase_date}
                onChange={(e) => setForm((p) => ({ ...p, purchase_date: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.order")}</label>
              <input
                type="number"
                value={form.display_order}
                onChange={(e) => setForm((p) => ({ ...p, display_order: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-300 mb-1">{t("equipment.form.notes")}</label>
              <textarea
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                rows={3}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
              />
              {t("equipment.form.active")}
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-gray-300 hover:text-white"
            >
              {t("equipment.form.cancel")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg"
            >
              {saving ? t("equipment.form.saving") : t("equipment.form.save")}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
