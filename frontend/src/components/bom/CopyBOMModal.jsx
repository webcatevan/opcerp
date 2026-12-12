/**
 * CopyBOMModal — Copy an existing BOM to a different product.
 *
 * Prompts the user to select a target product and optionally toggle
 * whether to include BOM lines, then POSTs the copy request.
 */
import { useState, useEffect } from "react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../Toast";
import { useI18n } from "../../hooks/useI18n";
import SearchableSelect from "../SearchableSelect";
import Modal from "../Modal";

export default function CopyBOMModal({ isOpen, onClose, onSuccess, sourceBom }) {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();

  const [targetProductId, setTargetProductId] = useState("");
  const [includeLines, setIncludeLines] = useState(true);
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Reset state and fetch products when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setTargetProductId("");
    setIncludeLines(true);
    setSubmitting(false);

    let cancelled = false;
    const fetchProducts = async () => {
      setLoadingProducts(true);
      try {
        const data = await api.get("/api/v1/items?limit=500&active_only=true");
        if (!cancelled) setProducts(data.items || []);
      } catch {
        if (!cancelled) toast.error(t("bom.toast.loadProductsFailed"));
      } finally {
        if (!cancelled) setLoadingProducts(false);
      }
    };
    fetchProducts();
    return () => {
      cancelled = true;
    };
  }, [isOpen, api, toast, t]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!targetProductId) {
      toast.error(t("bom.toast.selectTargetProduct"));
      return;
    }

    setSubmitting(true);
    try {
      await api.post(`/api/v1/admin/bom/${sourceBom.id}/copy`, {
        target_product_id: parseInt(targetProductId, 10),
        include_lines: includeLines,
      });
      toast.success(t("bom.toast.copied"));
      onSuccess?.();
    } catch (err) {
      toast.error(
        t("bom.toast.copyFailed", {
          error: err.message || t("bom.page.networkError"),
        })
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!sourceBom) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t("bom.copy.title")}>
      {/* Header */}
      <div className="p-6 border-b border-gray-700" data-zh-skip>
        <h2 className="text-xl font-semibold text-white">
          {t("bom.copy.title")}
        </h2>
        <p className="text-sm text-gray-400 mt-1">
          {t("bom.copy.source")}{" "}
          <span className="text-blue-400 font-mono">
            {sourceBom.code || sourceBom.name}
          </span>
          {sourceBom.product_name && (
            <span className="text-gray-500 ml-1">
              {t("bom.copy.sourceProduct", { name: sourceBom.product_name })}
            </span>
          )}
        </p>
      </div>

      <form onSubmit={handleSubmit} data-zh-skip>
        <div className="p-6 space-y-5">
          {/* Target Product */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              {t("bom.copy.targetProduct")}{" "}
              <span className="text-red-400">{t("bom.copy.required")}</span>
            </label>
            {loadingProducts ? (
              <div className="text-gray-500 text-sm py-2">
                {t("bom.copy.loadingProducts")}
              </div>
            ) : (
              <SearchableSelect
                options={products}
                value={targetProductId}
                onChange={(val) => setTargetProductId(val)}
                placeholder={t("bom.copy.searchPlaceholder")}
                displayKey="name"
                valueKey="id"
                formatOption={(opt) =>
                  t("bom.copy.optionFormat", { sku: opt.sku, name: opt.name })
                }
              />
            )}
            <p className="text-xs text-gray-500 mt-1">
              {t("bom.copy.targetHint")}
            </p>
          </div>

          {/* Include Lines Toggle */}
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="includeLines"
              checked={includeLines}
              onChange={(e) => setIncludeLines(e.target.checked)}
              className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="includeLines" className="text-sm text-gray-300">
              {t("bom.copy.includeLines")}
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 p-6 border-t border-gray-700">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-gray-400 hover:text-white border border-gray-600 rounded-lg text-sm"
          >
            {t("bom.action.cancel")}
          </button>
          <button
            type="submit"
            disabled={submitting || !targetProductId}
            className="px-6 py-2 bg-purple-600 hover:bg-purple-500 disabled:bg-purple-600/50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium"
          >
            {submitting ? t("bom.action.copying") : t("bom.copy.submit")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
