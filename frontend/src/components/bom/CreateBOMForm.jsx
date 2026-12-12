import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { API_URL } from "../../config/api";
import SearchableSelect from "../SearchableSelect";
import { useI18n } from "../../hooks/useI18n";

export default function CreateBOMForm({ onClose, onCreate, existingBoms = [] }) {
  const { t } = useI18n();
  const [formData, setFormData] = useState({
    product_id: "",
    name: "",
    revision: "1.0",
  });
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [existingBomWarning, setExistingBomWarning] = useState(null);
  const [forceNewVersion, setForceNewVersion] = useState(false);

  const fetchProducts = useCallback(async () => {
    try {
      const res = await fetch(
        `${API_URL}/api/v1/products?limit=500&is_raw_material=false`,
        {
          credentials: "include",
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || t("bom.create.errLoadProducts"));
      }
      const data = await res.json();
      setProducts(data.items || data);
    } catch (err) {
      setError(err.message || t("bom.create.errLoadProductsRefresh"));
    }
  }, [t]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // Handle returning from product creation with polling retry logic
  useEffect(() => {
    const checkPendingCreation = async () => {
      const bomPending = sessionStorage.getItem("bom_creation_pending");
      if (!bomPending) return;

      sessionStorage.removeItem("bom_creation_pending");

      // Implement polling with retries to handle slow networks
      const maxRetries = 3;
      const retryDelays = [0, 1000, 2000]; // 0ms, 1s, 2s

      for (let i = 0; i < maxRetries; i++) {
        if (i > 0) {
          await new Promise((resolve) => setTimeout(resolve, retryDelays[i]));
        }
        await fetchProducts();
        // After final retry, stop regardless of result
        if (i === maxRetries - 1) break;
      }
    };

    // Check on mount
    checkPendingCreation();

    // Also check when window regains focus (user returns from another tab/window)
    const handleFocus = async () => {
      const bomPending = sessionStorage.getItem("bom_creation_pending");
      if (bomPending) {
        sessionStorage.removeItem("bom_creation_pending");
        await fetchProducts();
      }
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [fetchProducts]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.product_id) {
      setError(t("bom.create.errSelectProduct"));
      return;
    }

    // If product has existing BOM and user didn't check "force new version", block
    if (existingBomWarning && !forceNewVersion) {
      setError(t("bom.create.errForceOrView"));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Add force_new parameter if creating a new version
      const url = forceNewVersion
        ? `${API_URL}/api/v1/admin/bom?force_new=true`
        : `${API_URL}/api/v1/admin/bom`;

      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          product_id: parseInt(formData.product_id),
          name: formData.name || null,
          revision: formData.revision,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || t("bom.create.errCreate"));
      }

      const newBom = await res.json();
      onCreate(newBom);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" data-zh-skip>
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm">
          {error}
        </div>
      )}

      <div>
        <div className="flex justify-between items-center mb-1">
          <label className="block text-sm text-gray-400">
            {t("bom.create.product")}
          </label>
          <Link
            to="/admin/items?action=new"
            className="text-xs text-blue-400 hover:text-blue-300 underline"
            onClick={() => {
              // Store that we're coming from BOM creation
              sessionStorage.setItem("bom_creation_pending", "true");
            }}
          >
            {t("bom.create.createNewItem")}
          </Link>
        </div>
        <SearchableSelect
          options={products}
          value={formData.product_id}
          onChange={(val) => {
            setFormData({ ...formData, product_id: val });
            // Check if product already has a BOM
            const existingBom = existingBoms.find(
              (b) => b.product_id === parseInt(val) && b.active
            );
            if (existingBom) {
              setExistingBomWarning(existingBom);
              setForceNewVersion(false);
            } else {
              setExistingBomWarning(null);
              setForceNewVersion(false);
            }
          }}
          placeholder={t("bom.create.selectProduct")}
          displayKey="name"
          valueKey="id"
        />
        <p className="text-xs text-gray-500 mt-1">
          {t("bom.create.dontSeeProduct")}{" "}
          <Link
            to="/admin/items?action=new"
            className="text-blue-400 hover:text-blue-300 underline"
            onClick={() =>
              sessionStorage.setItem("bom_creation_pending", "true")
            }
          >
            {t("bom.create.createItFirst")}
          </Link>
          {t("bom.create.thenReturn")}
        </p>
      </div>

      {/* Existing BOM Warning */}
      {existingBomWarning && (
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4 text-yellow-200">
          <div className="font-semibold mb-2">
            {t("bom.create.existingTitle")}
          </div>
          <p className="text-sm text-yellow-300 mb-3">
            {t("bom.create.existingSummary", {
              code: existingBomWarning.code || existingBomWarning.name,
              version: existingBomWarning.version,
              count: existingBomWarning.line_count,
            })}
          </p>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="forceNewVersion"
              checked={forceNewVersion}
              onChange={(e) => setForceNewVersion(e.target.checked)}
              className="w-4 h-4 rounded border-gray-600 bg-gray-700 text-yellow-600 focus:ring-yellow-500"
            />
            <label htmlFor="forceNewVersion" className="text-sm">
              {t("bom.create.forceNewVersion")}
            </label>
          </div>
          {!forceNewVersion && (
            <p className="text-xs text-gray-400 mt-2">
              {t("bom.create.existingTip")}
            </p>
          )}
        </div>
      )}

      <div>
        <label className="block text-sm text-gray-400 mb-1">
          {t("bom.create.name")}
        </label>
        <input
          type="text"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          placeholder={t("bom.create.namePlaceholder")}
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
        />
      </div>

      <div>
        <label className="block text-sm text-gray-400 mb-1">
          {t("bom.create.revision")}
        </label>
        <input
          type="text"
          value={formData.revision}
          onChange={(e) =>
            setFormData({ ...formData, revision: e.target.value })
          }
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
        />
      </div>

      <div className="flex gap-2 pt-4">
        <button
          type="submit"
          disabled={loading || (existingBomWarning && !forceNewVersion)}
          className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {loading
            ? t("bom.action.creating")
            : forceNewVersion
              ? t("bom.create.submitNewVersion")
              : t("bom.create.submit")}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
        >
          {t("bom.action.cancel")}
        </button>
      </div>
    </form>
  );
}
