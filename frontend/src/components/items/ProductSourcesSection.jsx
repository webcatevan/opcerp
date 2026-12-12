/**
 * ProductSourcesSection — purchase sources for an item (Taobao / shops / vendors).
 * Shown on the edit item form after the product exists.
 */
import { useCallback, useEffect, useState } from "react";
import { API_URL } from "../../config/api";
import { useI18n } from "../../hooks/useI18n";

const CHANNELS = [
  { value: "taobao", labelKey: "items.form.sources.channel.taobao" },
  { value: "tmall", labelKey: "items.form.sources.channel.tmall" },
  { value: "1688", labelKey: "items.form.sources.channel.1688" },
  { value: "jd", labelKey: "items.form.sources.channel.jd" },
  { value: "pinduoduo", labelKey: "items.form.sources.channel.pinduoduo" },
  { value: "other", labelKey: "items.form.sources.channel.other" },
];

const emptyDraft = () => ({
  channel: "taobao",
  shop_name: "",
  product_title: "",
  product_url: "",
  shop_url: "",
  vendor_id: null,
  vendor_sku: "",
  unit_cost: "",
  min_order_qty: "",
  lead_time_days: "",
  is_preferred: false,
  notes: "",
});

export default function ProductSourcesSection({ productId }) {
  const { t } = useI18n();
  const [sources, setSources] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [draft, setDraft] = useState(null);
  const [editingId, setEditingId] = useState(null);

  const channelLabel = (value) => {
    const found = CHANNELS.find((c) => c.value === value);
    return found ? t(found.labelKey) : value;
  };

  const load = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const [srcRes, vendorRes] = await Promise.all([
        fetch(`${API_URL}/api/v1/items/${productId}/sources`, {
          credentials: "include",
        }),
        fetch(`${API_URL}/api/v1/vendors`, { credentials: "include" }),
      ]);
      if (!srcRes.ok) throw new Error(t("items.form.sources.loadFailed"));
      setSources(await srcRes.json());
      if (vendorRes.ok) {
        const data = await vendorRes.json();
        setVendors(Array.isArray(data) ? data : data.items || []);
      }
    } catch (err) {
      setError(err.message || t("items.form.sources.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [productId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const startCreate = () => {
    setEditingId(null);
    setDraft(emptyDraft());
  };

  const startEdit = (row) => {
    setEditingId(row.id);
    setDraft({
      channel: row.channel || "taobao",
      shop_name: row.shop_name || "",
      product_title: row.product_title || "",
      product_url: row.product_url || "",
      shop_url: row.shop_url || "",
      vendor_id: row.vendor_id || null,
      vendor_sku: row.vendor_sku || "",
      unit_cost: row.unit_cost ?? "",
      min_order_qty: row.min_order_qty ?? "",
      lead_time_days: row.lead_time_days ?? "",
      is_preferred: Boolean(row.is_preferred),
      notes: row.notes || "",
    });
  };

  const cancelDraft = () => {
    setDraft(null);
    setEditingId(null);
  };

  const payloadFromDraft = () => ({
    channel: draft.channel,
    shop_name: draft.shop_name.trim() || null,
    product_title: draft.product_title.trim() || null,
    product_url: draft.product_url.trim() || null,
    shop_url: draft.shop_url.trim() || null,
    vendor_id: draft.vendor_id || null,
    vendor_sku: draft.vendor_sku.trim() || null,
    unit_cost: draft.unit_cost === "" ? null : Number(draft.unit_cost),
    min_order_qty: draft.min_order_qty === "" ? null : Number(draft.min_order_qty),
    lead_time_days: draft.lead_time_days === "" ? null : parseInt(draft.lead_time_days, 10),
    is_preferred: Boolean(draft.is_preferred),
    notes: draft.notes.trim() || null,
    currency_code: "CNY",
  });

  const saveDraft = async () => {
    if (!draft.product_url.trim() && !draft.shop_name.trim() && !draft.product_title.trim()) {
      setError(t("items.form.sources.validationMin"));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const body = payloadFromDraft();
      const url = editingId
        ? `${API_URL}/api/v1/items/${productId}/sources/${editingId}`
        : `${API_URL}/api/v1/items/${productId}/sources`;
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || t("items.form.sources.saveFailed"));
      }
      cancelDraft();
      await load();
    } catch (err) {
      setError(typeof err.message === "string" ? err.message : t("items.form.sources.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!window.confirm(t("items.form.sources.confirmDelete"))) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/items/${productId}/sources/${id}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error(t("items.form.sources.deleteFailed"));
      await load();
    } catch (err) {
      setError(err.message || t("items.form.sources.deleteFailed"));
    } finally {
      setSaving(false);
    }
  };

  const setPreferred = async (id) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/api/v1/items/${productId}/sources/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_preferred: true }),
      });
      if (!res.ok) throw new Error(t("items.form.sources.preferredFailed"));
      await load();
    } catch (err) {
      setError(err.message || t("items.form.sources.preferredFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pt-4 border-t border-gray-700 space-y-3" data-zh-skip>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{t("items.form.sources.title")}</h3>
          <p className="text-xs text-gray-400 mt-0.5">
            {t("items.form.sources.subtitle")}
          </p>
        </div>
        {!draft && (
          <button
            type="button"
            onClick={startCreate}
            className="shrink-0 px-3 py-1.5 text-sm bg-gray-700 hover:bg-gray-600 text-white rounded-lg"
          >
            {t("items.form.sources.add")}
          </button>
        )}
      </div>

      {error && (
        <div className="p-2 text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">{t("items.form.sources.loading")}</p>
      ) : sources.length === 0 && !draft ? (
        <p className="text-sm text-gray-500">{t("items.form.sources.empty")}</p>
      ) : (
        <ul className="space-y-2">
          {sources.map((row) => (
            <li
              key={row.id}
              className="rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-amber-300">{channelLabel(row.channel)}</span>
                    {row.is_preferred && (
                      <span className="text-xs px-1.5 py-0.5 rounded bg-blue-600/30 text-blue-300">
                        {t("items.form.sources.preferred")}
                      </span>
                    )}
                    {row.shop_name && (
                      <span className="text-gray-200 truncate">{row.shop_name}</span>
                    )}
                  </div>
                  {row.product_title && (
                    <p className="text-sm text-gray-300 truncate">{row.product_title}</p>
                  )}
                  {row.product_url && (
                    <a
                      href={row.product_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-400 hover:underline break-all"
                      data-zh-skip
                    >
                      {row.product_url}
                    </a>
                  )}
                  <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                    {row.vendor_sku && (
                      <span data-zh-skip>
                        {t("items.form.sources.vendorSkuLabel", { sku: row.vendor_sku })}
                      </span>
                    )}
                    {row.unit_cost != null && (
                      <span>
                        ¥{Number(row.unit_cost).toFixed(2)}
                      </span>
                    )}
                    {row.lead_time_days != null && (
                      <span>
                        {t("items.form.sources.leadDays", { days: row.lead_time_days })}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-1 shrink-0">
                  {!row.is_preferred && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setPreferred(row.id)}
                      className="text-xs text-gray-400 hover:text-white"
                    >
                      {t("items.form.sources.setPreferred")}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving || Boolean(draft)}
                    onClick={() => startEdit(row)}
                    className="text-xs text-gray-400 hover:text-white"
                  >
                    {t("items.form.sources.edit")}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => remove(row.id)}
                    className="text-xs text-red-400 hover:text-red-300"
                  >
                    {t("items.form.sources.delete")}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {draft && (
        <div className="rounded-lg border border-gray-600 bg-gray-900/80 p-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.channel")}</label>
              <select
                value={draft.channel}
                onChange={(e) => setDraft({ ...draft, channel: e.target.value })}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
              >
                {CHANNELS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {t(c.labelKey)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.vendorOptional")}</label>
              <select
                value={draft.vendor_id || ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    vendor_id: e.target.value ? parseInt(e.target.value, 10) : null,
                  })
                }
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
              >
                <option value="">{t("items.form.sources.vendorNone")}</option>
                {vendors.filter((v) => v.is_active !== false).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.shopName")}</label>
              <input
                type="text"
                value={draft.shop_name}
                onChange={(e) => setDraft({ ...draft, shop_name: e.target.value })}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
                placeholder={t("items.form.sources.shopPlaceholder")}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.productTitle")}</label>
            <input
              type="text"
              value={draft.product_title}
              onChange={(e) => setDraft({ ...draft, product_title: e.target.value })}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
              placeholder={t("items.form.sources.productTitlePlaceholder")}
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.productUrl")}</label>
            <input
              type="url"
              value={draft.product_url}
              onChange={(e) => setDraft({ ...draft, product_url: e.target.value })}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
              placeholder="https://item.taobao.com/item.htm?id=…"
              data-zh-skip
            />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.shopUrl")}</label>
            <input
              type="url"
              value={draft.shop_url}
              onChange={(e) => setDraft({ ...draft, shop_url: e.target.value })}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
              placeholder="https://shop….taobao.com/"
              data-zh-skip
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.vendorSku")}</label>
              <input
                type="text"
                value={draft.vendor_sku}
                onChange={(e) => setDraft({ ...draft, vendor_sku: e.target.value })}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
                data-zh-skip
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.unitCost")}</label>
              <input
                type="number"
                step="0.01"
                value={draft.unit_cost}
                onChange={(e) => setDraft({ ...draft, unit_cost: e.target.value })}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.leadTime")}</label>
              <input
                type="number"
                min="0"
                value={draft.lead_time_days}
                onChange={(e) => setDraft({ ...draft, lead_time_days: e.target.value })}
                className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">{t("items.form.sources.notes")}</label>
            <input
              type="text"
              value={draft.notes}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-sm"
              placeholder={t("items.form.sources.notesPlaceholder")}
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input
              type="checkbox"
              checked={draft.is_preferred}
              onChange={(e) => setDraft({ ...draft, is_preferred: e.target.checked })}
              className="rounded border-gray-600"
            />
            {t("items.form.sources.setPreferredFlag")}
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={cancelDraft}
              disabled={saving}
              className="px-3 py-1.5 text-sm text-gray-300 hover:text-white"
            >
              {t("items.form.sources.cancel")}
            </button>
            <button
              type="button"
              onClick={saveDraft}
              disabled={saving}
              className="px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-lg disabled:opacity-50"
            >
              {saving ? t("items.form.sources.saving") : t("items.form.sources.save")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
