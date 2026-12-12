import { useState, useEffect } from "react";
import { useApi } from "../../../hooks/useApi";
import { useToast } from "../../../components/Toast";
import { useI18n } from "../../../hooks/useI18n";

/**
 * MaterialTraceability - Quality traceability system
 * 
 * Features:
 * - Forward traceability (spool → products → customers)
 * - Backward traceability (product → materials → vendors)
 * - DHR export
 */
export default function MaterialTraceability() {
  const { t } = useI18n();
  const api = useApi();
  const [activeTab, setActiveTab] = useState("forward");
  const [spools, setSpools] = useState([]);
  const [loadingSpools, setLoadingSpools] = useState(false);

  // Fetch spools for forward trace
  useEffect(() => {
    if (activeTab === "forward" && spools.length === 0) {
      const fetchSpools = async () => {
        setLoadingSpools(true);
        try {
          const data = await api.get(`/api/v1/spools?limit=200`);
          setSpools(Array.isArray(data) ? data : (data.items || []));
        } catch (err) {
          console.error("Failed to fetch spools:", err);
          setSpools([]);
        } finally {
          setLoadingSpools(false);
        }
      };
      fetchSpools();
    }
  }, [activeTab, spools.length, api]);

  return (
    <div className="space-y-6 p-6" data-zh-skip>
      <div>
        <h1 className="text-2xl font-bold text-white">{t("quality.trace.title")}</h1>
        <p className="text-gray-400 mt-1">{t("quality.trace.subtitle")}</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-800">
        <button
          onClick={() => setActiveTab("forward")}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "forward"
              ? "text-white border-b-2 border-blue-500"
              : "text-gray-400 hover:text-gray-300"
          }`}
        >
          {t("quality.trace.tab.forward")}
        </button>
        <button
          onClick={() => setActiveTab("backward")}
          className={`px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "backward"
              ? "text-white border-b-2 border-blue-500"
              : "text-gray-400 hover:text-gray-300"
          }`}
        >
          {t("quality.trace.tab.backward")}
        </button>
      </div>

      {/* Content */}
      {activeTab === "forward" && (
        <ForwardTrace spools={spools} loadingSpools={loadingSpools} />
      )}
      {activeTab === "backward" && <BackwardTrace />}
    </div>
  );
}

/**
 * Forward Trace - Spool → Products → Customers
 */
function ForwardTrace({ spools, loadingSpools }) {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [spoolId, setSpoolId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleTrace = async (e) => {
    e.preventDefault();
    if (!spoolId) {
      toast.error(t("quality.trace.forward.selectSpool"));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await api.get(`/api/v1/traceability/forward/spool/${spoolId}`);
      setResult(data);
    } catch (err) {
      setError(err.message);
      toast.error(t("quality.trace.error", { message: err.message }));
    } finally {
      setLoading(false);
    }
  };

  const exportDHR = () => {
    if (!result) return;
    const dataStr = JSON.stringify(result, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DHR-${result.spool?.spool_number || "trace"}-${new Date().toISOString().split("T")[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(t("quality.trace.dhrExported"));
  };

  return (
    <div className="space-y-4" data-zh-skip>
      {/* Search Form */}
      <div className="bg-gray-800 rounded-lg p-4">
        <form onSubmit={handleTrace} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-2">
              {t("quality.trace.forward.selectLabel")}
            </label>
            <select
              value={spoolId}
              onChange={(e) => setSpoolId(e.target.value)}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
              disabled={loadingSpools}
            >
              <option value="">{t("quality.trace.forward.selectPlaceholder")}</option>
              {spools.map((spool) => (
                <option key={spool.id} value={spool.id}>
                  {spool.spool_number} - {spool.product_name || spool.product_sku}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={loading || !spoolId}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50"
          >
            {loading ? t("quality.trace.forward.tracing") : t("quality.trace.forward.submit")}
          </button>
        </form>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-900/20 border border-red-500/30 rounded-lg p-4 text-red-400">
          {error}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-4">
          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-gray-800 rounded-lg p-4">
              <div className="text-sm text-gray-400">{t("quality.trace.summary.productionOrders")}</div>
              <div className="text-2xl font-bold text-white">
                {result.summary?.total_production_orders || 0}
              </div>
            </div>
            <div className="bg-gray-800 rounded-lg p-4">
              <div className="text-sm text-gray-400">{t("quality.trace.summary.unitsProduced")}</div>
              <div className="text-2xl font-bold text-white">
                {result.summary?.total_units_produced || 0}
              </div>
            </div>
            <div className="bg-gray-800 rounded-lg p-4">
              <div className="text-sm text-gray-400">{t("quality.trace.summary.salesOrders")}</div>
              <div className="text-2xl font-bold text-white">
                {result.summary?.affected_sales_orders || 0}
              </div>
            </div>
            <div className="bg-gray-800 rounded-lg p-4">
              <div className="text-sm text-gray-400">{t("quality.trace.summary.customers")}</div>
              <div className="text-2xl font-bold text-white">
                {result.summary?.affected_customers || 0}
              </div>
            </div>
          </div>

          {/* Spool Info */}
          {result.spool && (
            <div className="bg-gray-800 rounded-lg p-4">
              <h3 className="text-lg font-semibold text-white mb-3">{t("quality.trace.spoolInfo")}</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-400">{t("quality.trace.spoolNumber")}</span>
                  <span className="text-white ml-2">{result.spool.spool_number}</span>
                </div>
                <div>
                  <span className="text-gray-400">{t("quality.trace.material")}</span>
                  <span className="text-white ml-2">
                    {result.spool.material_name || result.spool.product_name}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400">{t("quality.trace.weight")}</span>
                  <span className="text-white ml-2">
                    {result.spool.current_weight_g || result.spool.current_weight_kg}g /{" "}
                    {result.spool.initial_weight_g || result.spool.initial_weight_kg}g
                  </span>
                </div>
                {result.spool.supplier_lot_number && (
                  <div>
                    <span className="text-gray-400">{t("quality.trace.lotNumber")}</span>
                    <span className="text-white ml-2">{result.spool.supplier_lot_number}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Usage Tree */}
          {result.usage && result.usage.length > 0 && (
            <div className="bg-gray-800 rounded-lg p-4">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-lg font-semibold text-white">{t("quality.trace.usageDetails")}</h3>
                <button
                  onClick={exportDHR}
                  className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-sm rounded"
                >
                  {t("quality.trace.exportDhr")}
                </button>
              </div>
              <div className="space-y-3">
                {result.usage.map((usage, idx) => (
                  <div key={idx} className="bg-gray-700/50 rounded-lg p-3">
                    <div className="flex items-center justify-between mb-2">
                      <div className="font-medium text-white">
                        {usage.production_order?.code || t("quality.trace.productionOrder")}
                      </div>
                      <div className="text-sm text-gray-400">
                        {t("quality.trace.consumed", {
                          amount: usage.material_consumed_g || usage.material_consumed_kg,
                        })}
                      </div>
                    </div>
                    <div className="text-sm text-gray-400">
                      {t("quality.trace.product", {
                        name: usage.production_order?.product_name || t("quality.trace.na"),
                      })}
                    </div>
                    {usage.sales_order && (
                      <div className="text-sm text-gray-400 mt-1">
                        {t("quality.trace.salesOrder", {
                          order: usage.sales_order.order_number,
                          customer: usage.sales_order.customer_name || t("quality.trace.customer"),
                        })}
                      </div>
                    )}
                    {usage.serial_numbers && usage.serial_numbers.length > 0 && (
                      <div className="text-sm text-gray-400 mt-1">
                        {t("quality.trace.serialNumbers", {
                          numbers: usage.serial_numbers.map((s) => s.serial_number).join(", "),
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Backward Trace - Product → Materials → Vendors
 */
function BackwardTrace() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [traceType, setTraceType] = useState("serial");
  const [searchValue, setSearchValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const handleTrace = async (e) => {
    e.preventDefault();
    if (!searchValue) {
      toast.error(t("quality.trace.backward.enterValue"));
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const endpoint =
        traceType === "serial"
          ? `/api/v1/traceability/backward/serial/${encodeURIComponent(searchValue)}`
          : `/api/v1/traceability/backward/sales-order/${searchValue}`;

      const data = await api.get(endpoint);
      setResult(data);
    } catch (err) {
      setError(err.message);
      toast.error(t("quality.trace.error", { message: err.message }));
    } finally {
      setLoading(false);
    }
  };

  const exportDHR = () => {
    if (!result) return;
    const dataStr = JSON.stringify(result, null, 2);
    const dataBlob = new Blob([dataStr], { type: "application/json" });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `DHR-backward-${traceType}-${searchValue}-${new Date().toISOString().split("T")[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(t("quality.trace.dhrExported"));
  };

  return (
    <div className="space-y-4" data-zh-skip>
      {/* Search Form */}
      <div className="bg-gray-800 rounded-lg p-4">
        <form onSubmit={handleTrace} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-2">{t("quality.trace.backward.traceType")}</label>
            <select
              value={traceType}
              onChange={(e) => {
                setTraceType(e.target.value);
                setSearchValue("");
                setResult(null);
              }}
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
            >
              <option value="serial">{t("quality.trace.backward.serial")}</option>
              <option value="sales_order">{t("quality.trace.backward.salesOrder")}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-2">
              {traceType === "serial"
                ? t("quality.trace.backward.serialLabel")
                : t("quality.trace.backward.soLabel")}
            </label>
            <input
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder={
                traceType === "serial"
                  ? t("quality.trace.backward.serialPlaceholder")
                  : t("quality.trace.backward.soPlaceholder")
              }
              className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !searchValue}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50"
          >
            {loading
              ? t("quality.trace.backward.tracing")
              : t("quality.trace.backward.submit")}
          </button>
        </form>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-900/20 border border-red-500/30 rounded-lg p-4 text-red-400">
          {error}
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-4">
          {/* Product Info */}
          {result.product && (
            <div className="bg-gray-800 rounded-lg p-4">
              <h3 className="text-lg font-semibold text-white mb-3">{t("quality.trace.productInfo")}</h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-400">{t("quality.trace.productLabel")}</span>
                  <span className="text-white ml-2">{result.product.name || result.product.sku}</span>
                </div>
                {result.serial_number && (
                  <div>
                    <span className="text-gray-400">{t("quality.trace.serialLabel")}</span>
                    <span className="text-white ml-2">{result.serial_number.serial_number}</span>
                  </div>
                )}
                {result.production_order && (
                  <div>
                    <span className="text-gray-400">{t("quality.trace.poLabel")}</span>
                    <span className="text-white ml-2">
                      {result.production_order.code || result.production_order.id}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Material Lineage */}
          {result.material_lineage && result.material_lineage.length > 0 && (
            <div className="bg-gray-800 rounded-lg p-4">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-lg font-semibold text-white">{t("quality.trace.materialLineage")}</h3>
                <button
                  onClick={exportDHR}
                  className="px-3 py-1 bg-green-600 hover:bg-green-700 text-white text-sm rounded"
                >
                  {t("quality.trace.exportDhr")}
                </button>
              </div>
              <div className="space-y-3">
                {result.material_lineage.map((material, idx) => (
                  <div key={idx} className="bg-gray-700/50 rounded-lg p-3">
                    <div className="font-medium text-white mb-2">
                      {material.spool?.spool_number ||
                        t("quality.trace.spoolFallback", { id: material.spool_id })}
                    </div>
                    <div className="text-sm text-gray-400 space-y-1">
                      <div>
                        {t("quality.trace.lineage.material", {
                          name: material.material_name || material.product_name || t("quality.trace.na"),
                        })}
                      </div>
                      <div>
                        {t("quality.trace.lineage.weightUsed", {
                          amount: material.weight_consumed_g || material.weight_consumed_kg,
                        })}
                      </div>
                      {material.supplier_lot_number && (
                        <div>
                          {t("quality.trace.lineage.lot", { lot: material.supplier_lot_number })}
                        </div>
                      )}
                      {material.vendor && (
                        <div>
                          {t("quality.trace.lineage.vendor", {
                            name: material.vendor.name || material.vendor_name,
                          })}
                        </div>
                      )}
                      {material.purchase_order && (
                        <div>
                          {t("quality.trace.lineage.po", {
                            number: material.purchase_order.po_number || material.po_number,
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(!result.material_lineage || result.material_lineage.length === 0) && (
            <div className="bg-gray-800 rounded-lg p-4 text-center text-gray-400">
              {t("quality.trace.noLineage")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
