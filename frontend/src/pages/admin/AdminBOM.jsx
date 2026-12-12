import React, { useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useI18n } from "../../hooks/useI18n";
import { useToast } from "../../components/Toast";
import EmptyState from "../../components/EmptyState";
import CreateBOMForm from "../../components/bom/CreateBOMForm";
import CreateProductionOrderModal from "../../components/bom/CreateProductionOrderModal";
import CopyBOMModal from "../../components/bom/CopyBOMModal";
import BOMDetailView from "../../components/bom/BOMDetailView";
import Modal from "../../components/Modal";

// Create BOM Form
export default function AdminBOM() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [boms, setBoms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedBOM, setSelectedBOM] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showProductionModal, setShowProductionModal] = useState(false);
  const [productionBOM, setProductionBOM] = useState(null);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [copyBom, setCopyBom] = useState(null);
  const [filters, setFilters] = useState({
    search: searchParams.get("search") || "",
    active: searchParams.get("active") || "all",
  });

  const productId = searchParams.get("product");
  const quotedQuantity = searchParams.get("quantity");
  const quoteId = searchParams.get("quote_id");

  // Store quote context for production order creation
  const [quoteContext, setQuoteContext] = useState(null);

  const fetchBOMs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.search) params.set("search", filters.search);
      if (filters.active !== "all")
        params.set("active", filters.active === "active");

      const data = await api.get(`/api/v1/admin/bom?${params}`);
      setBoms(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, api]);

  useEffect(() => {
    fetchBOMs();
  }, [fetchBOMs]);

  // Define handleViewBOM before useEffect that uses it
  const handleViewBOM = useCallback(
    async (bomId) => {
      try {
        const data = await api.get(`/api/v1/admin/bom/${bomId}`);
        setSelectedBOM(data);
      } catch (err) {
        setError(
          t("bom.page.loadFailed", {
            error: err.message || t("bom.page.unknownError"),
          })
        );
      }
    },
    [api, t]
  );

  // Track whether URL-driven auto-open has been performed
  const autoOpenedRef = useRef(false);

  // Reset auto-open tracking when URL params change
  useEffect(() => {
    autoOpenedRef.current = false;
  }, [productId, quotedQuantity, quoteId]);

  // Auto-open BOM for a specific product if passed in URL
  useEffect(() => {
    if (productId && boms.length > 0 && !autoOpenedRef.current) {
      const matchingBOM = boms.find(
        (b) => b.product_id === parseInt(productId)
      );
      if (matchingBOM) {
        // Store quote context before clearing params
        if (quotedQuantity || quoteId) {
          setQuoteContext({
            quantity: parseInt(quotedQuantity) || 1,
            quoteId: quoteId ? parseInt(quoteId) : null,
          });
        }
        handleViewBOM(matchingBOM.id);
        // Clear the params after opening
        setSearchParams({});
        // Mark that auto-open has been performed
        autoOpenedRef.current = true;
      }
    }
  }, [
    productId,
    boms,
    quotedQuantity,
    quoteId,
    handleViewBOM,
    setSearchParams,
  ]);

  const handleDeleteBOM = async (bomId) => {
    if (!confirm(t("bom.toast.deleteConfirm"))) return;

    try {
      await api.del(`/api/v1/admin/bom/${bomId}`);
      toast.success(t("bom.toast.deleted"));
      fetchBOMs();
    } catch (err) {
      toast.error(
        t("bom.toast.deleteFailed", {
          error: err.message || t("bom.page.networkError"),
        })
      );
    }
  };

  const handleCopyBOM = (bom) => {
    setCopyBom(bom);
    setShowCopyModal(true);
  };

  const handleCreateProductionOrder = (bom) => {
    setProductionBOM(bom);
    setShowProductionModal(true);
  };

  const handleProductionOrderCreated = (newOrder) => {
    setShowProductionModal(false);
    setProductionBOM(null);
    setSelectedBOM(null);
    // Navigate directly to the new production order detail page
    navigate(`/admin/production/${newOrder.id}`);
  };

  return (
    <div className="space-y-6" data-zh-skip>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("bom.page.title")}</h1>
          <p className="text-gray-400 mt-1">{t("bom.page.subtitle")}</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-lg hover:from-blue-500 hover:to-purple-500"
        >
          {t("bom.page.createBom")}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder={t("bom.filter.searchPlaceholder")}
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500"
          />
        </div>
        <select
          value={filters.active}
          onChange={(e) => setFilters({ ...filters, active: e.target.value })}
          className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
        >
          <option value="all">{t("bom.filter.allStatus")}</option>
          <option value="active">{t("bom.filter.activeOnly")}</option>
          <option value="inactive">{t("bom.filter.inactiveOnly")}</option>
        </select>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        </div>
      )}

      {/* BOM List */}
      {!loading && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-gray-800/50">
              <tr>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("bom.col.code")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("bom.col.name")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("bom.col.product")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("bom.col.version")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("bom.col.components")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("bom.col.totalCost")}
                </th>
                <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("bom.col.status")}
                </th>
                <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                  {t("bom.col.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {boms.map((bom) => (
                <tr
                  key={bom.id}
                  className="border-b border-gray-800 hover:bg-gray-800/50"
                >
                  <td className="py-3 px-4 text-white font-medium">
                    {bom.code}
                  </td>
                  <td className="py-3 px-4 text-gray-300">{bom.name}</td>
                  <td className="py-3 px-4 text-gray-400">
                    {bom.product_name ||
                      bom.product?.name ||
                      t("bom.page.productFallback", { id: bom.product_id })}
                  </td>
                  <td className="py-3 px-4 text-gray-400">
                    {t("bom.page.versionRevision", {
                      version: bom.version,
                      revision: bom.revision,
                    })}
                  </td>
                  <td className="py-3 px-4 text-gray-400">
                    {bom.line_count || 0}
                  </td>
                  <td className="py-3 px-4 text-green-400 font-medium">
                    ${parseFloat(bom.total_cost || 0).toFixed(2)}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-1 rounded-full text-xs ${
                        bom.active
                          ? "bg-green-500/20 text-green-400"
                          : "bg-gray-500/20 text-gray-400"
                      }`}
                    >
                      {bom.active
                        ? t("bom.status.active")
                        : t("bom.status.inactive")}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      onClick={() => handleViewBOM(bom.id)}
                      className="text-blue-400 hover:text-blue-300 text-sm"
                    >
                      {t("bom.action.view")}
                    </button>
                    <button
                      onClick={() => handleCopyBOM(bom)}
                      className="text-purple-400 hover:text-purple-300 text-sm"
                    >
                      {t("bom.action.copy")}
                    </button>
                    <button
                      onClick={() => handleDeleteBOM(bom.id)}
                      className="text-red-400 hover:text-red-300 text-sm"
                    >
                      {t("bom.action.delete")}
                    </button>
                  </td>
                </tr>
              ))}
              {boms.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-4">
                    {filters.search || filters.active !== "all" ? (
                      <EmptyState
                        icon="filter"
                        title={t("bom.empty.filteredTitle")}
                        onClearFilters={() => setFilters({ search: "", active: "all" })}
                      />
                    ) : (
                      <EmptyState
                        icon="items"
                        title={t("bom.empty.title")}
                        description={t("bom.empty.description")}
                        actionLabel={t("bom.empty.actionCreate")}
                        onAction={() => setShowCreateModal(true)}
                      />
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* BOM Detail Modal */}
      <Modal
        isOpen={!!selectedBOM}
        onClose={() => setSelectedBOM(null)}
        title={t("bom.page.modalTitle", { code: selectedBOM?.code })}
        className="w-full max-w-6xl"
      >
        <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-white">
              {t("bom.page.modalTitle", { code: selectedBOM?.code })}
            </h2>
            <button
              onClick={() => setSelectedBOM(null)}
              className="text-gray-400 hover:text-white p-1"
              aria-label={t("bom.page.closeAria")}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          {selectedBOM && (
            <BOMDetailView
              bom={selectedBOM}
              onClose={() => setSelectedBOM(null)}
              onUpdate={() => {
                fetchBOMs();
                handleViewBOM(selectedBOM.id);
              }}
              onCreateProductionOrder={handleCreateProductionOrder}
            />
          )}
        </div>
      </Modal>

      {/* Production Order Modal */}
      <Modal
        isOpen={showProductionModal}
        onClose={() => {
          setShowProductionModal(false);
          setProductionBOM(null);
        }}
        title={t("bom.page.createProductionModalTitle")}
        className="w-full max-w-2xl"
      >
        <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-white">
              {t("bom.page.createProductionModalTitle")}
            </h2>
            <button onClick={() => {
              setShowProductionModal(false);
              setProductionBOM(null);
            }} className="text-gray-400 hover:text-white p-1" aria-label={t("bom.page.closeAria")}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          {productionBOM && (
            <CreateProductionOrderModal
              bom={productionBOM}
              quoteContext={quoteContext}
              onClose={() => {
                setShowProductionModal(false);
                setProductionBOM(null);
                setQuoteContext(null);
              }}
              onSuccess={handleProductionOrderCreated}
            />
          )}
        </div>
      </Modal>

      {/* Create BOM Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={t("bom.page.createBomModalTitle")}
        className="w-full max-w-2xl"
      >
        <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-white">
              {t("bom.page.createBomModalTitle")}
            </h2>
            <button
              onClick={() => setShowCreateModal(false)}
              className="text-gray-400 hover:text-white p-1"
              aria-label={t("bom.page.closeAria")}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <CreateBOMForm
            onClose={() => setShowCreateModal(false)}
            onCreate={(newBom) => {
              setShowCreateModal(false);
              fetchBOMs();
              handleViewBOM(newBom.id);
            }}
            existingBoms={boms}
          />
        </div>
      </Modal>

      {/* Copy BOM Modal */}
      <CopyBOMModal
        isOpen={showCopyModal}
        onClose={() => {
          setShowCopyModal(false);
          setCopyBom(null);
        }}
        onSuccess={() => {
          setShowCopyModal(false);
          setCopyBom(null);
          fetchBOMs();
        }}
        sourceBom={copyBom}
      />
    </div>
  );
}
