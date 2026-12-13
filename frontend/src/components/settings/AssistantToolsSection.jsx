/**
 * System Parameters — Smart Apps API tool catalog CRUD.
 */
import { useCallback, useEffect, useState } from "react";
import Modal from "../Modal";
import { useApi } from "../../hooks/useApi";
import { useI18n } from "../../hooks/useI18n";
import { useToast } from "../Toast";

const EMPTY = {
  tool_id: "",
  name: "",
  description: "",
  handler_key: "stock_query",
  http_method: "GET",
  api_path: "",
  args_schema: "{}",
  keywords: "",
  example_utterances: "",
  risk_level: "read",
  enabled: true,
  sort_order: "100",
};

function parseJsonField(raw, fallback) {
  try {
    const v = JSON.parse(raw || "");
    return v ?? fallback;
  } catch {
    return null;
  }
}

function parseList(raw) {
  return String(raw || "")
    .split(/[,，\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function AssistantToolsSection() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [rows, setRows] = useState([]);
  const [handlers, setHandlers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, h] = await Promise.all([
        api.get("/api/v1/admin/assistant-tools"),
        api.get("/api/v1/admin/assistant-tools/handlers"),
      ]);
      setRows(list || []);
      setHandlers(h?.handlers || []);
    } catch (err) {
      toast.error(err.message || t("systemParams.assistant.loadFailed"));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY,
      handler_key: handlers[0] || "stock_query",
    });
    setShowForm(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      tool_id: row.tool_id,
      name: row.name,
      description: row.description || "",
      handler_key: row.handler_key,
      http_method: row.http_method || "GET",
      api_path: row.api_path || "",
      args_schema: JSON.stringify(row.args_schema || {}, null, 2),
      keywords: (row.keywords || []).join(", "),
      example_utterances: (row.example_utterances || []).join("\n"),
      risk_level: row.risk_level || "read",
      enabled: row.enabled,
      sort_order: String(row.sort_order ?? 100),
    });
    setShowForm(true);
  }

  async function save() {
    if (!form.name.trim() || (!editing && !form.tool_id.trim())) {
      toast.error(t("systemParams.assistant.required"));
      return;
    }
    const args_schema = parseJsonField(form.args_schema, {});
    if (args_schema === null) {
      toast.error(t("systemParams.assistant.badJson"));
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: form.name.trim(),
        description: form.description.trim(),
        handler_key: form.handler_key,
        http_method: form.http_method.trim() || "GET",
        api_path: form.api_path.trim(),
        args_schema,
        keywords: parseList(form.keywords),
        example_utterances: parseList(form.example_utterances),
        risk_level: form.risk_level,
        enabled: form.enabled,
        sort_order: Number(form.sort_order) || 100,
      };
      if (editing) {
        await api.put(`/api/v1/admin/assistant-tools/${editing.tool_id}`, body);
        toast.success(t("systemParams.assistant.updated"));
      } else {
        await api.post("/api/v1/admin/assistant-tools", {
          ...body,
          tool_id: form.tool_id.trim(),
        });
        toast.success(t("systemParams.assistant.created"));
      }
      setShowForm(false);
      await load();
    } catch (err) {
      toast.error(err.message || t("systemParams.assistant.saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(row) {
    try {
      await api.put(`/api/v1/admin/assistant-tools/${row.tool_id}`, {
        enabled: !row.enabled,
      });
      await load();
    } catch (err) {
      toast.error(err.message || t("systemParams.assistant.saveFailed"));
    }
  }

  async function remove(row) {
    if (!window.confirm(t("systemParams.assistant.deleteConfirm", { id: row.tool_id }))) {
      return;
    }
    try {
      await api.del(`/api/v1/admin/assistant-tools/${row.tool_id}`);
      toast.success(t("systemParams.assistant.deleted"));
      await load();
    } catch (err) {
      toast.error(err.message || t("systemParams.assistant.deleteFailed"));
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
      </div>
    );
  }

  return (
    <div className="space-y-4" data-zh-skip>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-white">
            {t("systemParams.assistant.title")}
          </h2>
          <p className="text-sm text-gray-400 mt-1">
            {t("systemParams.assistant.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg shrink-0"
        >
          {t("systemParams.assistant.add")}
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full text-sm">
          <thead className="bg-gray-800 text-gray-400 text-left">
            <tr>
              <th className="px-3 py-2">{t("systemParams.assistant.col.id")}</th>
              <th className="px-3 py-2">{t("systemParams.assistant.col.name")}</th>
              <th className="px-3 py-2">{t("systemParams.assistant.col.handler")}</th>
              <th className="px-3 py-2">{t("systemParams.assistant.col.path")}</th>
              <th className="px-3 py-2">{t("systemParams.assistant.col.risk")}</th>
              <th className="px-3 py-2">{t("systemParams.assistant.col.enabled")}</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-gray-800 text-gray-200">
                <td className="px-3 py-2 font-mono text-xs">{row.tool_id}</td>
                <td className="px-3 py-2">{row.name}</td>
                <td className="px-3 py-2 font-mono text-xs text-blue-300">
                  {row.handler_key}
                </td>
                <td className="px-3 py-2 text-xs text-gray-400 max-w-[14rem] truncate">
                  {row.api_path}
                </td>
                <td className="px-3 py-2 text-xs">{row.risk_level}</td>
                <td className="px-3 py-2">
                  <button
                    type="button"
                    onClick={() => toggleEnabled(row)}
                    className={`text-xs px-2 py-0.5 rounded ${
                      row.enabled
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-gray-700 text-gray-400"
                    }`}
                  >
                    {row.enabled
                      ? t("systemParams.assistant.on")
                      : t("systemParams.assistant.off")}
                  </button>
                </td>
                <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => openEdit(row)}
                    className="text-blue-400 hover:text-blue-300 text-xs"
                  >
                    {t("systemParams.assistant.edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(row)}
                    className="text-red-400 hover:text-red-300 text-xs"
                  >
                    {t("systemParams.assistant.delete")}
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-gray-500">
                  {t("systemParams.assistant.empty")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        title={
          editing
            ? t("systemParams.assistant.editTitle")
            : t("systemParams.assistant.createTitle")
        }
        className="w-full max-w-2xl mx-auto p-6"
      >
        <div className="space-y-3" data-zh-skip>
          <div className="flex justify-between items-center mb-2">
            <h3 className="text-lg font-semibold text-white">
              {editing
                ? t("systemParams.assistant.editTitle")
                : t("systemParams.assistant.createTitle")}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-gray-400 hover:text-white"
            >
              ×
            </button>
          </div>

          {!editing && (
            <label className="block text-sm text-gray-400">
              tool_id
              <input
                className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                value={form.tool_id}
                onChange={(e) => setForm({ ...form, tool_id: e.target.value })}
              />
            </label>
          )}
          <label className="block text-sm text-gray-400">
            {t("systemParams.assistant.col.name")}
            <input
              className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className="block text-sm text-gray-400">
            {t("systemParams.assistant.desc")}
            <textarea
              className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-gray-400">
              handler_key
              <select
                className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                value={form.handler_key}
                onChange={(e) =>
                  setForm({ ...form, handler_key: e.target.value })
                }
              >
                {(handlers.length ? handlers : [form.handler_key]).map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm text-gray-400">
              {t("systemParams.assistant.col.risk")}
              <select
                className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                value={form.risk_level}
                onChange={(e) =>
                  setForm({ ...form, risk_level: e.target.value })
                }
              >
                <option value="read">read</option>
                <option value="confirm_write">confirm_write</option>
              </select>
            </label>
          </div>
          <label className="block text-sm text-gray-400">
            {t("systemParams.assistant.col.path")}
            <input
              className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white font-mono text-xs"
              value={form.api_path}
              onChange={(e) => setForm({ ...form, api_path: e.target.value })}
            />
          </label>
          <label className="block text-sm text-gray-400">
            {t("systemParams.assistant.keywords")}
            <input
              className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
              value={form.keywords}
              onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              placeholder="库存, stock, …"
            />
          </label>
          <label className="block text-sm text-gray-400">
            {t("systemParams.assistant.examples")}
            <textarea
              className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
              rows={2}
              value={form.example_utterances}
              onChange={(e) =>
                setForm({ ...form, example_utterances: e.target.value })
              }
            />
          </label>
          <label className="block text-sm text-gray-400">
            args_schema (JSON)
            <textarea
              className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white font-mono text-xs"
              rows={4}
              value={form.args_schema}
              onChange={(e) =>
                setForm({ ...form, args_schema: e.target.value })
              }
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm text-gray-400">
              sort_order
              <input
                className="mt-1 w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                value={form.sort_order}
                onChange={(e) =>
                  setForm({ ...form, sort_order: e.target.value })
                }
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-300 mt-6">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) =>
                  setForm({ ...form, enabled: e.target.checked })
                }
              />
              {t("systemParams.assistant.col.enabled")}
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3 py-2 text-sm text-gray-300 hover:text-white"
            >
              {t("assistant.close")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm rounded-lg"
            >
              {saving ? "…" : t("systemParams.assistant.save")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
