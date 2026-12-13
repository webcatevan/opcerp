import { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useI18n } from "../../hooks/useI18n";
import { useToast } from "../../components/Toast";
import PurchasingChart from "../../components/purchasing/PurchasingChart";
import VendorModal from "../../components/purchasing/VendorModal";
import VendorDetailPanel from "../../components/purchasing/VendorDetailPanel";
import POCreateModal from "../../components/purchasing/POCreateModal";
import PODetailModal from "../../components/purchasing/PODetailModal";
import ReceiveModal from "../../components/purchasing/ReceiveModal";
import PurchaseOrdersTab from "../../components/purchasing/PurchaseOrdersTab";
import VendorsTab from "../../components/purchasing/VendorsTab";
import LowStockTab from "../../components/purchasing/LowStockTab";
import BuyListTab from "../../components/purchasing/BuyListTab";
import { normalizeList } from "../../lib/normalizeList";

export default function AdminPurchasing() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "orders";
  const [activeTab, setActiveTab] = useState(initialTab); // orders | vendors | import | low-stock

  // Initial items for PO modal (from URL params)
  const [initialItemsForPO, setInitialItemsForPO] = useState([]);
  const [preselectedVendorId, setPreselectedVendorId] = useState(null);

  // Track if we've already processed the create_po URL param
  const createPOProcessedRef = useRef(false);

  // Sync tab with URL
  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const [orders, setOrders] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({ status: "all", search: "" });

  // Low Stock State
  const [lowStockItems, setLowStockItems] = useState([]);
  const [lowStockSummary, setLowStockSummary] = useState(null);
  const [lowStockLoading, setLowStockLoading] = useState(false);
  const [selectedLowStockIds, setSelectedLowStockIds] = useState(new Set());

  // Company Settings (for auto-calc tax)
  const [companySettings, setCompanySettings] = useState(null);

  // Modals
  const [showVendorModal, setShowVendorModal] = useState(false);
  const [showVendorDetail, setShowVendorDetail] = useState(false);
  const [showPOModal, setShowPOModal] = useState(false);
  const [showReceiveModal, setShowReceiveModal] = useState(false);
  const [selectedPO, setSelectedPO] = useState(null);
  const [selectedVendor, setSelectedVendor] = useState(null);

  // Trend chart state
  const [purchasingTrend, setPurchasingTrend] = useState(null);
  const [trendPeriod, setTrendPeriod] = useState("MTD");
  const [trendLoading, setTrendLoading] = useState(false);

  // Handle create_po URL param - auto-open PO modal with pre-filled item + vendor
  useEffect(() => {
    const createPO = searchParams.get("create_po");
    const productId = searchParams.get("product_id");
    const quantity = searchParams.get("quantity");
    const vendorIdParam = searchParams.get("vendor_id");
    const unitCostParam = searchParams.get("unit_cost");

    // Open empty create modal when create_po=true without product_id (assistant deep-link)
    if (createPO === "true" && !productId) {
      if (createPOProcessedRef.current) return;
      createPOProcessedRef.current = true;
      setInitialItemsForPO([]);
      setPreselectedVendorId(null);
      setSelectedPO(null);
      setShowPOModal(true);
      setActiveTab("orders");
      const newParams = new URLSearchParams(searchParams);
      newParams.delete("create_po");
      setSearchParams(newParams, { replace: true });
      return;
    }

    // Only process prefilled create when we have the create_po flag and product_id
    if (createPO !== "true" || !productId) {
      // Reset the ref when there's no create_po param
      createPOProcessedRef.current = false;
      return;
    }

    // Don't process again if we've already handled this
    if (createPOProcessedRef.current) {
      return;
    }

    // Wait for products to load
    if (products.length === 0) {
      return;
    }

    // Mark as processed BEFORE doing anything else
    createPOProcessedRef.current = true;

    const vendorId = vendorIdParam ? parseInt(vendorIdParam, 10) : null;
    if (vendorId && !Number.isNaN(vendorId)) {
      setPreselectedVendorId(vendorId);
    } else {
      setPreselectedVendorId(null);
    }

    // Find the product in the products list
    const product = products.find(p => String(p.id) === String(productId));
    const costFromUrl = unitCostParam != null && unitCostParam !== ""
      ? parseFloat(unitCostParam)
      : null;

    if (product) {
      // Build initial items for the PO modal
      const initialItems = [{
        id: product.id,
        sku: product.sku,
        name: product.name,
        unit: product.unit || "EA",
        shortfall: quantity ? parseFloat(quantity) : 1,
        last_cost: (costFromUrl != null && !Number.isNaN(costFromUrl))
          ? costFromUrl
          : (product.last_cost || product.cost || 0),
      }];

      setInitialItemsForPO(initialItems);
      setSelectedPO(null);
      setShowPOModal(true);

      // Ensure we're on the orders tab
      setActiveTab("orders");

      toast.info(t("purchasing.toast.creatingPOForSku", { sku: product.sku }));
    } else {
      console.warn(`[AdminPurchasing] Product ID ${productId} not found in products list`);
      toast.warning(t("purchasing.toast.productNotFound"));

      // Still open the modal but without pre-filled data
      setSelectedPO(null);
      setShowPOModal(true);
      setActiveTab("orders");
    }

    // Clear the URL params after processing
    const newParams = new URLSearchParams(searchParams);
    newParams.delete("create_po");
    newParams.delete("product_id");
    newParams.delete("quantity");
    newParams.delete("vendor_id");
    newParams.delete("unit_cost");
    setSearchParams(newParams, { replace: true });
  }, [searchParams, products, setSearchParams, toast]);

  // Build shortage map from lowStockItems for PO modal product enhancement
  // This includes both reorder point shortages and MRP-driven shortages
  const shortageMap = useMemo(() => {
    const map = {};
    lowStockItems.forEach(item => {
      map[item.id] = {
        needs_reorder: true,
        shortfall: item.shortfall,
        mrp_shortage: item.mrp_shortage,
        shortage_source: item.shortage_source, // "reorder_point", "mrp", or "both"
      };
    });
    return map;
  }, [lowStockItems]);

  // Enhanced products with shortage data merged in
  // This allows the PO modal to show MRP shortages, not just reorder point items
  const enhancedProducts = useMemo(() => {
    return products.map(product => {
      const shortage = shortageMap[product.id];
      if (shortage) {
        return { ...product, ...shortage };
      }
      return product;
    });
  }, [products, shortageMap]);

  // Group selected low-stock items by vendor for bulk PO creation
  const selectedItemsByVendor = useMemo(() => {
    const grouped = {};
    lowStockItems
      .filter(item => selectedLowStockIds.has(item.id))
      .forEach(item => {
        const vendorId = item.preferred_vendor_id || 'no_vendor';
        const vendorName = item.preferred_vendor_name || t("purchasing.noPreferredVendor");
        if (!grouped[vendorId]) {
          grouped[vendorId] = {
            vendorId: vendorId === 'no_vendor' ? null : vendorId,
            vendorName,
            items: [],
            totalValue: 0,
          };
        }
        grouped[vendorId].items.push(item);
        grouped[vendorId].totalValue += (item.shortfall || 0) * (item.last_cost || 0);
      });
    return Object.values(grouped);
  }, [lowStockItems, selectedLowStockIds, t]);

  // Low stock checkbox handlers
  const toggleLowStockItem = (itemId) => {
    setSelectedLowStockIds(prev => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  const toggleAllLowStock = () => {
    if (selectedLowStockIds.size === lowStockItems.length) {
      setSelectedLowStockIds(new Set());
    } else {
      setSelectedLowStockIds(new Set(lowStockItems.map(i => i.id)));
    }
  };

  const clearLowStockSelection = () => {
    setSelectedLowStockIds(new Set());
  };

  const fetchPurchasingTrend = async (period) => {
    setTrendLoading(true);
    try {
      const data = await api.get(`/api/v1/admin/dashboard/purchasing-trend?period=${period}`);
      setPurchasingTrend(data);
    } catch (err) {
      console.error("Failed to fetch purchasing trend:", err);
    } finally {
      setTrendLoading(false);
    }
  };

  useEffect(() => {
    fetchPurchasingTrend(trendPeriod);
  }, [trendPeriod]);

  useEffect(() => {
    if (activeTab === "orders") fetchOrders();
    else if (activeTab === "vendors") fetchVendors();
    else if (activeTab === "low-stock") fetchLowStock();
    // Products are lazy-loaded when PO modal opens (not on every tab change)
  }, [activeTab, filters.status]);

  // Lazy-load products when PO modal opens (avoids 8k+ item fetch on page load)
  useEffect(() => {
    if (showPOModal && products.length === 0) {
      fetchProducts();
    }
  }, [showPOModal]);

  // Also fetch products when create_po URL param is present
  useEffect(() => {
    if (searchParams.get("create_po") === "true" && products.length === 0) {
      fetchProducts();
    }
  }, [searchParams]);

  // Fetch vendors, low stock count, and company settings on mount
  useEffect(() => {
    fetchVendors(false); // Silent fetch - don't show loading spinner
    fetchLowStock();
    fetchCompanySettings();
  }, []);

  // ============================================================================
  // Data Fetching
  // ============================================================================

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.status !== "all") params.set("status", filters.status);
      params.set("limit", "100");

      const data = await api.get(`/api/v1/purchase-orders?${params}`);
      setOrders(normalizeList(data).items);
    } catch (err) {
      setError(err.message);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchVendors = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const data = await api.get(`/api/v1/vendors?active_only=false`);
      setVendors(normalizeList(data, ["vendors"]).items);
    } catch (err) {
      if (showLoading) setError(err.message);
      setVendors([]);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const data = await api.get(`/api/v1/items?limit=2000`);
      setProducts(normalizeList(data, ["products"]).items);
    } catch (err) {
      // Products fetch failure is non-critical - product selector will just be empty
      console.error("[AdminPurchasing] Error fetching products:", err);
    }
  };

  const fetchLowStock = async () => {
    setLowStockLoading(true);
    try {
      const data = await api.get(`/api/v1/items/low-stock`);
      setLowStockItems(normalizeList(data).items);
      setLowStockSummary(data.summary || null);
    } catch {
      setError(t("purchasing.toast.lowStockLoadFailed"));
    } finally {
      setLowStockLoading(false);
    }
  };

  const fetchCompanySettings = async () => {
    try {
      const data = await api.get(`/api/v1/settings/company`);
      setCompanySettings(data);
    } catch (err) {
      // Non-critical - auto-calc tax just won't work
      console.error("Failed to fetch company settings:", err);
    }
  };

  const fetchPODetails = async (poId) => {
    try {
      const data = await api.get(`/api/v1/purchase-orders/${poId}`);
      setSelectedPO(data);
      return data;
    } catch (err) {
      setError(t("purchasing.toast.poLoadFailed", { error: err.message || t("purchasing.networkError") }));
    }
    return null;
  };

  // ============================================================================
  // Vendor CRUD
  // ============================================================================

  const handleSaveVendor = async (vendorData) => {
    try {
      if (selectedVendor) {
        await api.put(`/api/v1/vendors/${selectedVendor.id}`, vendorData);
      } else {
        await api.post(`/api/v1/vendors`, vendorData);
      }

      toast.success(selectedVendor ? t("purchasing.toast.vendorUpdated") : t("purchasing.toast.vendorCreated"));
      setShowVendorModal(false);
      setSelectedVendor(null);
      fetchVendors();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleDeleteVendor = async (vendorId) => {
    if (!confirm(t("purchasing.toast.confirmDeleteVendor"))) return;
    try {
      await api.del(`/api/v1/vendors/${vendorId}`);
      toast.success(t("purchasing.toast.vendorDeleted"));
      fetchVendors();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // ============================================================================
  // Purchase Order CRUD
  // ============================================================================

  const handleSavePO = async (poData, extras = {}) => {
    try {
      let saved;
      if (selectedPO) {
        saved = await api.put(`/api/v1/purchase-orders/${selectedPO.id}`, poData);
      } else {
        saved = await api.post(`/api/v1/purchase-orders`, poData);
      }

      const pending = extras.pendingDocuments || [];
      const poId = saved?.id || selectedPO?.id;
      if (poId && pending.length > 0) {
        const { default: axiosApi } = await import("../../api/axios");
        let uploaded = 0;
        const failures = [];
        for (const doc of pending) {
          try {
            const formData = new FormData();
            formData.append("file", doc.file);
            formData.append("document_type", doc.document_type || "other");
            await axiosApi.post(`/purchase-orders/${poId}/documents`, formData);
            uploaded += 1;
          } catch (uploadErr) {
            failures.push(doc.file?.name || "file");
            console.error("PO document upload failed:", uploadErr);
          }
        }
        if (failures.length) {
          toast.warning(
            t("purchasing.toast.poCreatedDocsPartial", {
              uploaded,
              failed: failures.length,
            }),
          );
        } else if (uploaded > 0) {
          toast.success(
            t("purchasing.toast.poCreatedWithDocs", { count: uploaded }),
          );
        } else {
          toast.success(
            selectedPO ? t("purchasing.toast.poUpdated") : t("purchasing.toast.poCreated"),
          );
        }
      } else {
        toast.success(
          selectedPO ? t("purchasing.toast.poUpdated") : t("purchasing.toast.poCreated"),
        );
      }

      setShowPOModal(false);
      setSelectedPO(null);
      fetchOrders();
    } catch (err) {
      toast.error(err.message);
      throw err;
    }
  };

  const handleStatusChange = async (poId, newStatus, extraData = {}) => {
    try {
      await api.post(
        `/api/v1/purchase-orders/${poId}/status`,
        { status: newStatus, ...extraData }
      );

      toast.success(t("purchasing.toast.statusUpdated", {
        status: ["draft","ordered","shipped","received","closed","cancelled"].includes(newStatus)
          ? t(`purchasing.status.${newStatus}`)
          : newStatus,
      }));
      fetchOrders();
      if (selectedPO?.id === poId) {
        fetchPODetails(poId);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleReceive = async (receiveData) => {
    try {
      const result = await api.post(
        `/api/v1/purchase-orders/${selectedPO.id}/receive`,
        receiveData
      );

      toast.success(
        t("purchasing.toast.received", {
          qty: result.total_quantity,
          count: result.transactions_created.length,
        })
      );
      setShowReceiveModal(false);
      fetchOrders();
      fetchPODetails(selectedPO.id);
      // Refresh products and low stock data to update inventory levels
      fetchProducts();
      fetchLowStock();
    } catch (err) {
      toast.error(err.message);
    }
  };

  // handleFileUpload removed - file uploads are now handled via DocumentUploadPanel

  const handleDeletePO = async (poId, poNumber) => {
    if (!confirm(t("purchasing.toast.confirmDeletePO", { number: poNumber }))) return;

    try {
      await api.del(`/api/v1/purchase-orders/${poId}`);

      toast.success(t("purchasing.toast.poDeleted"));
      fetchOrders();
      if (selectedPO?.id === poId) {
        setSelectedPO(null);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleCancelPO = async (poId, poNumber) => {
    if (!confirm(t("purchasing.toast.confirmCancelPO", { number: poNumber })))
      return;

    try {
      await api.post(
        `/api/v1/purchase-orders/${poId}/status`,
        { status: "cancelled" }
      );

      toast.success(t("purchasing.toast.poCancelled"));
      fetchOrders();
      if (selectedPO?.id === poId) {
        fetchPODetails(poId);
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  // Create PO from selected low-stock items for a specific vendor
  const handleCreatePOFromSelection = async (vendorGroup) => {
    if (!vendorGroup.vendorId) {
      toast.warning(t("purchasing.toast.bulkNoVendor"));
      return;
    }

    // Build initial items for PO modal
    const initialItems = vendorGroup.items.map(item => ({
      id: item.id,
      sku: item.sku,
      name: item.name,
      unit: item.unit || "EA",
      shortfall: item.reorder_quantity || item.shortfall || 1,
      last_cost: item.last_cost || 0,
    }));

    // Set initial items and open PO modal
    setInitialItemsForPO(initialItems);
    setPreselectedVendorId(vendorGroup.vendorId || null);
    setSelectedPO(null);

    // Ensure company settings are loaded
    if (!companySettings) {
      await fetchCompanySettings();
    }

    setShowPOModal(true);
    setActiveTab("orders");

    // Clear selection after creating PO
    clearLowStockSelection();

    toast.info(t("purchasing.toast.creatingPOForVendor", { vendor: vendorGroup.vendorName, count: initialItems.length }));
  };

  // Handle "Create PO" from individual low-stock row
  const handleCreatePOFromLowStockItem = async () => {
    setSelectedPO(null);
    if (!companySettings) {
      await fetchCompanySettings();
    }
    setShowPOModal(true);
  };

  // ============================================================================
  // Filters
  // ============================================================================

  const filteredOrders = orders.filter((o) => {
    if (!filters.search) return true;
    const search = filters.search.toLowerCase();
    return (
      o.po_number?.toLowerCase().includes(search) ||
      o.vendor_name?.toLowerCase().includes(search)
    );
  });

  const filteredVendors = vendors.filter((v) => {
    if (!filters.search) return true;
    const search = filters.search.toLowerCase();
    return (
      v.name?.toLowerCase().includes(search) ||
      v.code?.toLowerCase().includes(search) ||
      v.contact_name?.toLowerCase().includes(search)
    );
  });

  // ============================================================================
  // Render
  // ============================================================================

  return (
    <div className="space-y-6" data-zh-skip>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("purchasing.title")}</h1>
          <p className="text-gray-400 mt-1">
            {t("purchasing.subtitle")}
          </p>
        </div>
        <div className="flex gap-2">
          {activeTab === "vendors" && (
            <button
              onClick={() => {
                setSelectedVendor(null);
                setShowVendorModal(true);
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white font-medium"
            >
              {t("purchasing.newVendor")}
            </button>
          )}
          {activeTab === "orders" && (
            <>
              <button
                onClick={async () => {
                  setSelectedPO(null);
                  // Ensure company settings are loaded for auto-calc tax
                  if (!companySettings) {
                    await fetchCompanySettings();
                  }
                  setShowPOModal(true);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white font-medium"
              >
                {t("purchasing.newPO")}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Purchasing Trend Chart */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <PurchasingChart
          data={purchasingTrend}
          period={trendPeriod}
          onPeriodChange={setTrendPeriod}
          loading={trendLoading}
        />
      </div>

      {/* Tabs */}
      <div className="flex gap-4 border-b border-gray-800">
        <button
          onClick={() => setActiveTab("orders")}
          className={`pb-2 px-1 text-sm font-medium transition-colors ${
            activeTab === "orders"
              ? "text-blue-400 border-b-2 border-blue-400"
              : "text-gray-400 hover:text-white"
          }`}
        >
          {t("purchasing.tab.orders")}
        </button>
        <button
          onClick={() => setActiveTab("vendors")}
          className={`pb-2 px-1 text-sm font-medium transition-colors ${
            activeTab === "vendors"
              ? "text-blue-400 border-b-2 border-blue-400"
              : "text-gray-400 hover:text-white"
          }`}
        >
          {t("purchasing.tab.vendors")}
        </button>
        <button
          onClick={() => setActiveTab("import")}
          className={`pb-2 px-1 text-sm font-medium transition-colors ${
            activeTab === "import"
              ? "text-blue-400 border-b-2 border-blue-400"
              : "text-gray-400 hover:text-white"
          }`}
        >
          {t("purchasing.tab.import")}
        </button>
        <button
          onClick={() => setActiveTab("low-stock")}
          className={`pb-2 px-1 text-sm font-medium transition-colors flex items-center gap-2 ${
            activeTab === "low-stock"
              ? "text-orange-400 border-b-2 border-orange-400"
              : "text-gray-400 hover:text-white"
          }`}
        >
          {t("purchasing.tab.lowStock")}
          {lowStockItems.length > 0 && (
            <span className="bg-orange-500/20 text-orange-400 px-1.5 py-0.5 text-xs rounded-full">
              {lowStockItems.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab("buy-list")}
          className={`pb-2 px-1 text-sm font-medium transition-colors ${
            activeTab === "buy-list"
              ? "text-red-400 border-b-2 border-red-400"
              : "text-gray-400 hover:text-white"
          }`}
        >
          {t("purchasing.tab.buyList")}
        </button>
      </div>

      {/* Filters - hide on import, low-stock, and buy-list tabs */}
      {activeTab !== "import" && activeTab !== "low-stock" && activeTab !== "buy-list" && (
        <div className="flex flex-col sm:flex-row gap-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
          <div className="flex-1">
            <input
              type="text"
              placeholder={
                activeTab === "orders"
                  ? t("purchasing.search.orders")
                  : t("purchasing.search.vendors")
              }
              value={filters.search}
              onChange={(e) =>
                setFilters({ ...filters, search: e.target.value })
              }
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500"
            />
          </div>
          {activeTab === "orders" && (
            <select
              value={filters.status}
              onChange={(e) =>
                setFilters({ ...filters, status: e.target.value })
              }
              className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
            >
              <option value="all">{t("purchasing.filter.allStatus")}</option>
              <option value="draft">{t("purchasing.status.draft")}</option>
              <option value="ordered">{t("purchasing.status.ordered")}</option>
              <option value="shipped">{t("purchasing.status.shipped")}</option>
              <option value="received">{t("purchasing.status.received")}</option>
              <option value="closed">{t("purchasing.status.closed")}</option>
              <option value="cancelled">{t("purchasing.status.cancelled")}</option>
            </select>
          )}
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400">
          {error}
        </div>
      )}

      {/* Loading - only show for orders and vendors tabs (buy-list has its own loader) */}
      {loading && (activeTab === "orders" || activeTab === "vendors") && (
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        </div>
      )}

      {/* Purchase Orders Table */}
      {!loading && activeTab === "orders" && (
        <PurchaseOrdersTab
          filteredOrders={filteredOrders}
          totalOrders={orders.length}
          hasActiveFilters={!!(filters.search || (filters.status && filters.status !== "all"))}
          onClearFilters={() => setFilters({ status: "all", search: "" })}
          onCreatePO={() => { setSelectedPO(null); setShowPOModal(true); }}
          onViewPO={fetchPODetails}
          onStatusChange={handleStatusChange}
          onReceivePO={async (poId) => {
            await fetchPODetails(poId);
            setShowReceiveModal(true);
          }}
          onDeletePO={handleDeletePO}
          onCancelPO={handleCancelPO}
        />
      )}

      {/* Vendors Table */}
      {!loading && activeTab === "vendors" && (
        <VendorsTab
          filteredVendors={filteredVendors}
          hasActiveFilters={!!filters.search}
          onClearFilters={() => setFilters({ status: "all", search: "" })}
          onCreateVendor={() => { setSelectedVendor(null); setShowVendorModal(true); }}
          onViewVendor={(vendor) => {
            setSelectedVendor(vendor);
            setShowVendorDetail(true);
          }}
          onEditVendor={(vendor) => {
            setSelectedVendor(vendor);
            setShowVendorModal(true);
          }}
          onDeleteVendor={handleDeleteVendor}
        />
      )}

      {/* Import Tab — Amazon Business import is a PRO feature */}
      {activeTab === "import" && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-8 text-center">
          <h3 className="text-lg font-semibold text-white mb-2">
            {t("purchasing.import.title")}
          </h3>
          <p className="text-gray-400 text-sm mb-4">
            {t("purchasing.import.body")}
          </p>
          <a
            href="https://filaops.com/pricing"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-white font-medium"
          >
            {t("purchasing.import.learnMore")}
          </a>
        </div>
      )}

      {/* Low Stock Tab */}
      {activeTab === "low-stock" && (
        <LowStockTab
          lowStockItems={lowStockItems}
          lowStockSummary={lowStockSummary}
          lowStockLoading={lowStockLoading}
          selectedLowStockIds={selectedLowStockIds}
          selectedItemsByVendor={selectedItemsByVendor}
          toggleLowStockItem={toggleLowStockItem}
          toggleAllLowStock={toggleAllLowStock}
          clearLowStockSelection={clearLowStockSelection}
          fetchLowStock={fetchLowStock}
          onCreatePO={handleCreatePOFromLowStockItem}
          onCreatePOFromSelection={handleCreatePOFromSelection}
        />
      )}

      {/* Buy List Tab — HARD-7: computed-on-demand netting across all open demand */}
      {activeTab === "buy-list" && <BuyListTab />}

      {/* Vendor Modal */}
      {showVendorModal && (
        <VendorModal
          vendor={selectedVendor}
          onClose={() => {
            setShowVendorModal(false);
            setSelectedVendor(null);
          }}
          onSave={handleSaveVendor}
        />
      )}

      {/* Vendor Detail Panel */}
      {showVendorDetail && selectedVendor && (
        <VendorDetailPanel
          vendor={selectedVendor}
          onClose={() => {
            setShowVendorDetail(false);
            setSelectedVendor(null);
          }}
          onEdit={(vendor) => {
            setShowVendorDetail(false);
            setSelectedVendor(vendor);
            setShowVendorModal(true);
          }}
          onCreatePO={async () => {
            setShowVendorDetail(false);
            setSelectedPO(null);
            setInitialItemsForPO([]);
            setPreselectedVendorId(selectedVendor?.id || null);
            if (!companySettings) {
              await fetchCompanySettings();
            }
            setShowPOModal(true);
          }}
          onViewPO={async (poId) => {
            setShowVendorDetail(false);
            await fetchPODetails(poId);
          }}
        />
      )}

      {/* PO Modal */}
      {showPOModal && (
        <POCreateModal
          po={selectedPO}
          vendors={vendors}
          products={enhancedProducts}
          companySettings={companySettings}
          initialItems={initialItemsForPO}
          preselectedVendorId={preselectedVendorId}
          onClose={() => {
            setShowPOModal(false);
            setSelectedPO(null);
            setInitialItemsForPO([]);
            setPreselectedVendorId(null);
          }}
          onSave={handleSavePO}
          onProductsRefresh={fetchProducts}
        />
      )}

      {/* PO Detail Modal */}
      {selectedPO && !showPOModal && !showReceiveModal && (
        <PODetailModal
          po={selectedPO}
          onClose={() => setSelectedPO(null)}
          onStatusChange={handleStatusChange}
          onEdit={() => setShowPOModal(true)}
          onReceive={() => setShowReceiveModal(true)}
        />
      )}

      {/* Receive Modal */}
      {showReceiveModal && selectedPO && (
        <ReceiveModal
          po={selectedPO}
          onClose={() => setShowReceiveModal(false)}
          onReceive={handleReceive}
        />
      )}


    </div>
  );
}
