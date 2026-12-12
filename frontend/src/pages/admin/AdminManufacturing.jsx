import { useState, useEffect } from "react";
import RoutingEditor from "../../components/RoutingEditor";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../components/Toast";
import { useI18n } from "../../hooks/useI18n";
import WorkCenterCard from "../../components/manufacturing/WorkCenterCard";
import WorkCenterModal from "../../components/manufacturing/WorkCenterModal";
import ResourceModal from "../../components/manufacturing/ResourceModal";
import PrinterSetupModal from "../../components/manufacturing/PrinterSetupModal";
import { normalizeList } from "../../lib/normalizeList";

export default function AdminManufacturing() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState("work-centers");
  const [workCenters, setWorkCenters] = useState([]);
  const [routings, setRoutings] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal states
  const [showWorkCenterModal, setShowWorkCenterModal] = useState(false);
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [showRoutingModal, setShowRoutingModal] = useState(false);
  const [showPrinterSetupModal, setShowPrinterSetupModal] = useState(false);
  const [editingWorkCenter, setEditingWorkCenter] = useState(null);
  const [editingResource, setEditingResource] = useState(null);
  const [editingRouting, setEditingRouting] = useState(null);
  const [routingProductId, setRoutingProductId] = useState(null);
  const [selectedWorkCenter, setSelectedWorkCenter] = useState(null);

  // Fetch both on initial mount so tab badges show correct counts
  useEffect(() => {
    fetchWorkCenters();
    fetchRoutings();
    fetchProducts();
  }, []);

  const fetchWorkCenters = async () => {
    setLoading(true);
    try {
      const data = await api.get(`/api/v1/work-centers/?active_only=false`);
      setWorkCenters(normalizeList(data, ["work_centers", "workCenters"]).items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchRoutings = async () => {
    setLoading(true);
    try {
      const data = await api.get(`/api/v1/routings/`);
      setRoutings(normalizeList(data, ["routings"]).items);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const data = await api.get(`/api/v1/products?limit=500`);
      setProducts(normalizeList(data, ["products"]).items);
    } catch {
      // Products fetch failure is non-critical - product selector will just be empty
      setProducts([]);
    }
  };

  const handleSaveWorkCenter = async (formData) => {
    try {
      if (editingWorkCenter) {
        await api.put(`/api/v1/work-centers/${editingWorkCenter.id}`, formData);
      } else {
        await api.post(`/api/v1/work-centers/`, formData);
      }

      toast.success(
        editingWorkCenter
          ? t("manufacturing.toast.wcUpdated")
          : t("manufacturing.toast.wcCreated"),
      );
      setShowWorkCenterModal(false);
      setEditingWorkCenter(null);
      fetchWorkCenters();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeleteWorkCenter = async (wc) => {
    if (!confirm(t("manufacturing.confirm.deactivateWc", { name: wc.name })))
      return;

    try {
      await api.del(`/api/v1/work-centers/${wc.id}`);
      toast.success(t("manufacturing.toast.wcDeactivated"));
      fetchWorkCenters();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeleteResource = async (resource) => {
    if (
      !confirm(
        t("manufacturing.confirm.deleteResource", { name: resource.name }),
      )
    )
      return;

    try {
      await api.del(`/api/v1/work-centers/resources/${resource.id}`);
      toast.success(t("manufacturing.toast.resourceDeleted"));
      fetchWorkCenters(); // Refresh to update resource counts
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveResource = async (formData) => {
    try {
      if (editingResource) {
        await api.put(`/api/v1/work-centers/resources/${editingResource.id}`, formData);
      } else {
        await api.post(`/api/v1/work-centers/${selectedWorkCenter.id}/resources`, formData);
      }

      toast.success(
        editingResource
          ? t("manufacturing.toast.resourceUpdated")
          : t("manufacturing.toast.resourceCreated"),
      );
      setShowResourceModal(false);
      setEditingResource(null);
      fetchWorkCenters();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-6" data-zh-skip>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("manufacturing.title")}</h1>
          <p className="text-gray-400 mt-1">
            {t("manufacturing.subtitle")}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-700">
        <nav className="flex space-x-8">
          <button
            onClick={() => setActiveTab("work-centers")}
            className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === "work-centers"
                ? "border-blue-500 text-blue-400"
                : "border-transparent text-gray-400 hover:text-white hover:border-gray-600"
            }`}
          >
            {t("manufacturing.tab.workCenters")}
            <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-gray-700">
              {workCenters.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("routings")}
            className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${
              activeTab === "routings"
                ? "border-blue-500 text-blue-400"
                : "border-transparent text-gray-400 hover:text-white hover:border-gray-600"
            }`}
          >
            {t("manufacturing.tab.routings")}
            <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-gray-700">
              {routings.length}
            </span>
          </button>
        </nav>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-500/30 rounded-lg p-4 text-red-400">
          {error}
        </div>
      )}

      {/* Work Centers Tab */}
      {activeTab === "work-centers" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <button
              onClick={() => setShowPrinterSetupModal(true)}
              className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                />
              </svg>
              {t("manufacturing.printerSetup")}
            </button>
            <button
              onClick={() => {
                setEditingWorkCenter(null);
                setShowWorkCenterModal(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
            >
              {t("manufacturing.addWorkCenter")}
            </button>
          </div>

          {loading ? (
            <div className="text-center py-12 text-gray-400">{t("manufacturing.loading")}</div>
          ) : (
            <div className="grid gap-4">
              {workCenters.map((wc) => (
                <WorkCenterCard
                  key={wc.id}
                  workCenter={wc}
                  onEdit={() => {
                    setEditingWorkCenter(wc);
                    setShowWorkCenterModal(true);
                  }}
                  onDelete={() => handleDeleteWorkCenter(wc)}
                  onAddResource={() => {
                    setSelectedWorkCenter(wc);
                    setEditingResource(null);
                    setShowResourceModal(true);
                  }}
                  onEditResource={(r) => {
                    setSelectedWorkCenter(wc);
                    setEditingResource(r);
                    setShowResourceModal(true);
                  }}
                  onDeleteResource={handleDeleteResource}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Routings Tab */}
      {activeTab === "routings" && (
        <div className="space-y-4">
          <div className="flex justify-end items-center">
            <button
              onClick={() => {
                setEditingRouting(null);
                setRoutingProductId(null);
                setShowRoutingModal(true);
              }}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center gap-2"
            >
              {t("manufacturing.createRouting")}
            </button>
          </div>

          {loading ? (
            <div className="text-center py-12 text-gray-400">{t("manufacturing.loading")}</div>
          ) : routings.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-gray-400 mb-2">{t("manufacturing.routingsEmptyTitle")}</div>
              <p className="text-sm text-gray-500">
                {t("manufacturing.routingsEmptyDescription")}
              </p>
            </div>
          ) : (
            <div className="bg-gray-900 rounded-lg border border-gray-800 overflow-hidden">
              <div className="overflow-x-auto">
              <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="border-b border-gray-800 text-left text-sm text-gray-400">
                    <th className="px-4 py-3">{t("manufacturing.col.code")}</th>
                    <th className="px-4 py-3">{t("manufacturing.col.product")}</th>
                    <th className="px-4 py-3">{t("manufacturing.col.version")}</th>
                    <th className="px-4 py-3">{t("manufacturing.col.operations")}</th>
                    <th className="px-4 py-3">{t("manufacturing.col.totalTime")}</th>
                    <th className="px-4 py-3">{t("manufacturing.col.cost")}</th>
                    <th className="px-4 py-3">{t("manufacturing.col.status")}</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {routings.map((routing) => (
                    <tr
                      key={routing.id}
                      className={`border-b border-gray-800 hover:bg-gray-800/50 ${
                        routing.is_template ? "bg-green-900/10" : ""
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-blue-400">
                        {routing.code}
                        {routing.is_template && (
                          <span className="ml-2 px-2 py-0.5 rounded text-xs bg-green-900/30 text-green-400">
                            {t("manufacturing.template")}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-white">
                        {routing.is_template ? (
                          <span className="text-green-300">{routing.name}</span>
                        ) : (
                          routing.product_name ||
                          routing.product_sku ||
                          t("manufacturing.productFallback", {
                            id: routing.product_id,
                          })
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-400">
                        {t("manufacturing.versionLabel", {
                          version: routing.version,
                          revision: routing.revision,
                        })}
                      </td>
                      <td className="px-4 py-3 text-gray-400">
                        {t("manufacturing.stepsCount", {
                          count: routing.operation_count || 0,
                        })}
                      </td>
                      <td className="px-4 py-3 text-gray-400">
                        {routing.total_run_time_minutes
                          ? t("manufacturing.minutes", {
                              count: parseFloat(
                                routing.total_run_time_minutes,
                              ).toFixed(0),
                            })
                          : "-"}
                      </td>
                      <td className="px-4 py-3 text-green-400">
                        {routing.total_cost
                          ? `$${parseFloat(routing.total_cost).toFixed(2)}`
                          : "-"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-1 rounded text-xs ${
                            routing.is_active
                              ? "bg-green-900/30 text-green-400"
                              : "bg-gray-700 text-gray-400"
                          }`}
                        >
                          {routing.is_active
                            ? t("manufacturing.active")
                            : t("manufacturing.inactive")}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => {
                            setEditingRouting(routing);
                            setRoutingProductId(routing.product_id);
                            setShowRoutingModal(true);
                          }}
                          className="text-blue-400 hover:text-blue-300 text-sm"
                        >
                          {t("manufacturing.edit")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Work Center Modal */}
      {showWorkCenterModal && (
        <WorkCenterModal
          workCenter={editingWorkCenter}
          onClose={() => {
            setShowWorkCenterModal(false);
            setEditingWorkCenter(null);
          }}
          onSave={handleSaveWorkCenter}
        />
      )}

      {/* Resource Modal */}
      {showResourceModal && (
        <ResourceModal
          resource={editingResource}
          workCenter={selectedWorkCenter}
          onClose={() => {
            setShowResourceModal(false);
            setEditingResource(null);
          }}
          onSave={handleSaveResource}
        />
      )}

      {/* Printer Setup Modal */}
      {showPrinterSetupModal && (
        <PrinterSetupModal
          workCenters={workCenters}
          onClose={() => setShowPrinterSetupModal(false)}
          onAddPrinter={(wc) => {
            setShowPrinterSetupModal(false);
            setSelectedWorkCenter(wc);
            setEditingResource(null);
            setShowResourceModal(true);
          }}
        />
      )}

      {/* Routing Editor Modal */}
      {showRoutingModal && (
        <RoutingEditor
          isOpen={showRoutingModal}
          onClose={() => {
            setShowRoutingModal(false);
            setEditingRouting(null);
            setRoutingProductId(null);
          }}
          productId={routingProductId || editingRouting?.product_id || null}
          routingId={editingRouting?.id || null}
          products={products}
          onSuccess={() => {
            setShowRoutingModal(false);
            setEditingRouting(null);
            setRoutingProductId(null);
            fetchRoutings();
          }}
        />
      )}
    </div>
  );
}
