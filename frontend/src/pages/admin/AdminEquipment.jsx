import { useCallback, useEffect, useMemo, useState } from "react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../components/Toast";
import Modal from "../../components/Modal";

const CATEGORIES = [
  { value: "printer", label: "打印机" },
  { value: "soldering", label: "焊接工具" },
  { value: "metering", label: "计量检测" },
  { value: "hand_tool", label: "手工工具" },
  { value: "esd", label: "防静电" },
  { value: "storage", label: "收纳" },
  { value: "lighting", label: "照明放大" },
  { value: "other", label: "其他" },
];

const PRIORITIES = [
  { value: "required", label: "必选" },
  { value: "recommended", label: "建议" },
  { value: "optional", label: "可选" },
];

const STATUSES = [
  { value: "in_service", label: "在用" },
  { value: "spare", label: "备用" },
  { value: "maintenance", label: "维修中" },
  { value: "retired", label: "已报废" },
];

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

function labelOf(list, value) {
  return list.find((x) => x.value === value)?.label || value;
}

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
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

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
      toast.error(err.message || "加载设备台账失败");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, categoryFilter, statusFilter]);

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
      toast.error("请填写设备名称");
      return;
    }
    if (!editing && !form.code.trim()) {
      toast.error("请填写设备编码");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/api/v1/admin/equipment/${editing.code}`, toPayload(form, false));
        toast.success("设备已更新");
      } else {
        await api.post("/api/v1/admin/equipment", toPayload(form, true));
        toast.success("设备已创建");
      }
      setShowForm(false);
      await load();
    } catch (err) {
      toast.error(err.message || "保存失败");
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
      toast.success(row.active ? "已停用" : "已启用");
      await load();
    } catch (err) {
      toast.error(err.message || "更新状态失败");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">设备台账</h1>
          <p className="text-gray-400 mt-1">
            管理车间设备与工具。联网打印机请继续在「打印机」中维护，便于排产派工。
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
        >
          新建设备
        </button>
      </div>

      <div className="bg-gray-800 rounded-lg p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-gray-400 mb-1">分类</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
          >
            <option value="">全部</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-400 mb-1">状态</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
          >
            <option value="">全部</option>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div className="text-sm text-gray-400 ml-auto">
          共 {rows.length} 项 · 数量合计 {totals.qty}
          {totals.amount > 0 ? ` · 参考金额 ¥${totals.amount.toFixed(2)}` : ""}
        </div>
      </div>

      <div className="bg-gray-800 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-400">加载中…</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-gray-400">暂无设备记录</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-900/60 text-gray-400">
                <tr>
                  <th className="text-left px-4 py-3">编码</th>
                  <th className="text-left px-4 py-3">名称</th>
                  <th className="text-left px-4 py-3">分类</th>
                  <th className="text-left px-4 py-3">规格</th>
                  <th className="text-right px-4 py-3">数量</th>
                  <th className="text-right px-4 py-3">参考单价</th>
                  <th className="text-left px-4 py-3">优先级</th>
                  <th className="text-left px-4 py-3">状态</th>
                  <th className="text-left px-4 py-3">位置</th>
                  <th className="text-right px-4 py-3">操作</th>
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
                    <td className="px-4 py-3 text-gray-300">{labelOf(CATEGORIES, row.category)}</td>
                    <td className="px-4 py-3 text-gray-400 max-w-xs truncate" title={row.spec || ""}>
                      {row.spec || "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-white">{row.quantity}</td>
                    <td className="px-4 py-3 text-right text-gray-300">
                      {row.unit_cost == null ? "—" : `¥${Number(row.unit_cost).toFixed(2)}`}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{labelOf(PRIORITIES, row.priority)}</td>
                    <td className="px-4 py-3 text-gray-300">{labelOf(STATUSES, row.status)}</td>
                    <td className="px-4 py-3 text-gray-400">{row.location || "—"}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="text-blue-400 hover:underline mr-3"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(row)}
                        className="text-gray-400 hover:text-white"
                      >
                        {row.active ? "停用" : "启用"}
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
        title={editing ? "编辑设备" : "新建设备"}
        className="w-full max-w-2xl"
        disableClose={saving}
      >
        <form onSubmit={handleSave} className="p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">
            {editing ? "编辑设备" : "新建设备"}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-300 mb-1">编码</label>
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
              <label className="block text-sm text-gray-300 mb-1">名称</label>
              <input
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
                required
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">分类</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">状态</label>
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              >
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-300 mb-1">关键规格</label>
              <input
                value={form.spec}
                onChange={(e) => setForm((p) => ({ ...p, spec: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">数量</label>
              <input
                type="number"
                min="1"
                value={form.quantity}
                onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">参考单价（元）</label>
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
              <label className="block text-sm text-gray-300 mb-1">优先级</label>
              <select
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              >
                {PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">采购渠道</label>
              <input
                value={form.purchase_channel}
                onChange={(e) => setForm((p) => ({ ...p, purchase_channel: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">存放位置</label>
              <input
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">序列号</label>
              <input
                value={form.serial_number}
                onChange={(e) => setForm((p) => ({ ...p, serial_number: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">购置日期</label>
              <input
                type="date"
                value={form.purchase_date}
                onChange={(e) => setForm((p) => ({ ...p, purchase_date: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-300 mb-1">排序</label>
              <input
                type="number"
                value={form.display_order}
                onChange={(e) => setForm((p) => ({ ...p, display_order: e.target.value }))}
                className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm text-gray-300 mb-1">备注</label>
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
              启用
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-gray-300 hover:text-white"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg"
            >
              {saving ? "保存中…" : "保存"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
