/**
 * RoutingEditorContent - Core routing editor logic and UI
 *
 * Single source of truth for routing CRUD. Used by:
 * - RoutingEditor.jsx (modal wrapper — Items/Manufacturing pages)
 * - BOMDetailView.jsx (embedded — BOM page)
 */
import { useState, useEffect, useCallback, useMemo } from "react";
import { API_URL } from "../../config/api";
import OperationMaterialModal from "../OperationMaterialModal";
import OperationRow from "./OperationRow";
import AddOperationForm from "./AddOperationForm";
import RoutingModelFiles from "./RoutingModelFiles";
import RoutingProductSearch from "./RoutingProductSearch";
import { useI18n } from "../../hooks/useI18n";

export default function RoutingEditorContent({
  productId = null,
  routingId = null,
  products = [],
  isActive = false,
  embedded = false,
  onSuccess,
  onCancel,
  onRoutingDataChange,
  // Fired after a save that is persisted server-side (materials, operations,
  // template). Embedded BOM page uses it to refresh lines synced from routing.
  onRoutingChanged,
}) {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [routing, setRouting] = useState(null);
  const [operations, setOperations] = useState([]);
  const [workCenters, setWorkCenters] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [operationTypes, setOperationTypes] = useState([]);
  const [showAddOperation, setShowAddOperation] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [selectedProductId, setSelectedProductId] = useState(productId || "");
  const [productList] = useState(products || []);

  // Materials state
  const [operationMaterials, setOperationMaterials] = useState({});
  const [expandedOperations, setExpandedOperations] = useState({});
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [selectedOperationId, setSelectedOperationId] = useState(null);
  const [selectedOperation, setSelectedOperation] = useState(null);
  const [selectedMaterial, setSelectedMaterial] = useState(null);

  const [newOperation, setNewOperation] = useState({
    work_center_id: "",
    sequence: 1,
    operation_type: "",
    operation_code: "",
    operation_name: "",
    setup_time_minutes: 0,
    run_time_minutes: 0,
    wait_time_minutes: 0,
    move_time_minutes: 0,
    units_per_cycle: 1,
    scrap_rate_percent: 0,
    is_active: true,
  });

  const fetchRouting = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/routings/${routingId}`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setRouting(data);
        setOperations(data.operations || []);
      }
    } catch {
      // Routing fetch failure - will show empty editor
    }
  }, [routingId]);

  const fetchRoutingByProduct = useCallback(async (overrideProductId = null) => {
    const finalProductId = overrideProductId || selectedProductId || productId;
    if (!finalProductId) return;
    try {
      const res = await fetch(
        `${API_URL}/api/v1/routings/product/${finalProductId}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setRouting(data);
        setOperations(data.operations || []);
      } else if (res.status === 404) {
        setRouting(null);
        setOperations([]);
      }
    } catch {
      // Routing fetch failure - will show empty editor
    }
  }, [selectedProductId, productId]);

  const fetchWorkCenters = useCallback(async () => {
    try {
      const res = await fetch(
        `${API_URL}/api/v1/work-centers?active_only=true`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setWorkCenters(data || []);
      }
    } catch {
      // Work centers fetch failure is non-critical
    }
  }, []);

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await fetch(
        `${API_URL}/api/v1/routings?templates_only=true&active_only=true`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setTemplates(data || []);
      }
    } catch {
      // Templates fetch failure is non-critical
    }
  }, []);

  const fetchOperationTypes = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/operation-types`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setOperationTypes(data || []);
      }
    } catch {
      // Operation-types fetch failure is non-critical — the picker falls
      // back to showing just the bare code for any already-typed op
      // (operationTypeDisplay.describeOperationType's fallback table).
    }
  }, []);

  const fetchOperationMaterials = useCallback(async (operationId) => {
    if (!operationId) return;
    try {
      const res = await fetch(
        `${API_URL}/api/v1/routings/operations/${operationId}/materials`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setOperationMaterials((prev) => ({
          ...prev,
          [operationId]: data || [],
        }));
      }
    } catch {
      // Material fetch failure - materials will show as empty
    }
  }, []);

  // Stable key derived from operation IDs only — prevents re-fetching
  // materials on every keystroke (updateOperation creates a new array ref)
  const operationIdsKey = useMemo(
    () => operations.map((op) => op.id).filter(Boolean).join(","),
    [operations]
  );

  // Fetch materials for all operations when the set of operations changes
  useEffect(() => {
    if (!operationIdsKey) return;
    operationIdsKey
      .split(",")
      .map(Number)
      .forEach((id) => fetchOperationMaterials(id));
  }, [operationIdsKey, fetchOperationMaterials]);

  // Initial data load when activated
  useEffect(() => {
    if (isActive) {
      if (routingId) {
        fetchRouting();
      } else if (productId) {
        fetchRoutingByProduct();
      }
      fetchWorkCenters();
      fetchTemplates();
      fetchOperationTypes();
      setError(null);
      setOperationMaterials({});
      setExpandedOperations({});
    }
  }, [
    isActive,
    routingId,
    productId,
    fetchRouting,
    fetchRoutingByProduct,
    fetchWorkCenters,
    fetchTemplates,
    fetchOperationTypes,
  ]);

  // Notify parent of routing data changes (used by BOM page for cost display)
  useEffect(() => {
    onRoutingDataChange?.({
      routing,
      operations,
      operationMaterials,
      laborCost: routing?.total_cost ? parseFloat(routing.total_cost) : 0,
      opMaterialsCost: Object.values(operationMaterials)
        .flat()
        .reduce((sum, m) => sum + parseFloat(m.extended_cost || 0), 0),
    });
  }, [routing, operations, operationMaterials, onRoutingDataChange]);

  const handleApplyTemplate = async () => {
    if (!selectedTemplate) return;

    const finalProductId = parseInt(selectedProductId || productId);
    if (!finalProductId) return;

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/routings/apply-template`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template_id: parseInt(selectedTemplate),
          product_id: finalProductId,
          overrides: [],
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(
          err.detail || t("manufacturing.routing.error.applyTemplate")
        );
      }

      // Re-fetch full routing data (apply-template returns ApplyTemplateResponse,
      // but we need the full RoutingResponse shape for the editor)
      await fetchRoutingByProduct();
      onRoutingChanged?.();
      setSelectedTemplate("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRouting = async () => {
    const finalProductId = selectedProductId || productId;
    if (!finalProductId) {
      setError(t("manufacturing.routing.error.selectProduct"));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_URL}/api/v1/routings/`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: finalProductId,
          version: 1,
          revision: "1.0",
          is_active: true,
          operations: operations.map((op, idx) => ({
            work_center_id: op.work_center_id,
            sequence: idx + 1,
            operation_type: op.operation_type || null,
            operation_code: op.operation_code || "",
            operation_name: op.operation_name || "",
            setup_time_minutes: op.setup_time_minutes || 0,
            run_time_minutes: op.run_time_minutes || 0,
            wait_time_minutes: op.wait_time_minutes || 0,
            move_time_minutes: op.move_time_minutes || 0,
            units_per_cycle: op.units_per_cycle || 1,
            scrap_rate_percent: op.scrap_rate_percent || 0,
            is_active: op.is_active !== false,
          })),
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || t("manufacturing.routing.error.create"));
      }

      const data = await res.json();
      // Load the saved routing so operations get their ids; without this the
      // embedded editor kept showing unsaved rows and a second click created
      // a duplicate routing.
      await fetchRoutingByProduct(finalProductId);
      onRoutingChanged?.();
      onSuccess?.(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateRouting = async () => {
    if (!routing) return;

    setLoading(true);
    setError(null);

    try {
      for (let i = 0; i < operations.length; i++) {
        const op = operations[i];
        if (op.id) {
          const res = await fetch(
            `${API_URL}/api/v1/routings/operations/${op.id}`,
            {
              method: "PUT",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                work_center_id: op.work_center_id,
                sequence: i + 1,
                operation_type: op.operation_type || null,
                operation_code: op.operation_code || "",
                operation_name: op.operation_name || "",
                setup_time_minutes: op.setup_time_minutes || 0,
                run_time_minutes: op.run_time_minutes || 0,
                wait_time_minutes: op.wait_time_minutes || 0,
                move_time_minutes: op.move_time_minutes || 0,
                units_per_cycle: op.units_per_cycle || 1,
                scrap_rate_percent: op.scrap_rate_percent || 0,
                is_active: op.is_active !== false,
              }),
            }
          );
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || t("manufacturing.routing.error.updateOp"));
          }
        } else {
          const res = await fetch(
            `${API_URL}/api/v1/routings/${routing.id}/operations`,
            {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                work_center_id: op.work_center_id,
                sequence: i + 1,
                operation_type: op.operation_type || null,
                operation_code: op.operation_code || "",
                operation_name: op.operation_name || "",
                setup_time_minutes: op.setup_time_minutes || 0,
                run_time_minutes: op.run_time_minutes || 0,
                wait_time_minutes: op.wait_time_minutes || 0,
                move_time_minutes: op.move_time_minutes || 0,
                units_per_cycle: op.units_per_cycle || 1,
                scrap_rate_percent: op.scrap_rate_percent || 0,
                is_active: op.is_active !== false,
              }),
            }
          );
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.detail || t("manufacturing.routing.error.addOp"));
          }
        }
      }

      // Reload so newly added operations get their ids (needed to add
      // materials, and so a second save doesn't insert them again).
      if (routingId) {
        await fetchRouting();
      } else {
        await fetchRoutingByProduct();
      }
      onRoutingChanged?.();
      onSuccess?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = () => {
    if (routing) {
      handleUpdateRouting();
    } else {
      handleCreateRouting();
    }
  };

  const addOperation = async () => {
    if (loading) return;
    if (!newOperation.operation_type) {
      setError(t("manufacturing.routing.error.selectOpType"));
      return;
    }

    const workCenter = workCenters.find(
      (wc) => wc.id === parseInt(newOperation.work_center_id)
    );
    if (!workCenter) {
      setError(t("manufacturing.routing.error.selectWc"));
      return;
    }

    const finalProductId = selectedProductId || productId;
    const toPayload = (op, sequence) => ({
      work_center_id: parseInt(op.work_center_id),
      sequence,
      operation_type: op.operation_type || null,
      operation_code: op.operation_code || "",
      operation_name: op.operation_name || "",
      setup_time_minutes: op.setup_time_minutes || 0,
      run_time_minutes: op.run_time_minutes || 0,
      wait_time_minutes: op.wait_time_minutes || 0,
      move_time_minutes: op.move_time_minutes || 0,
      units_per_cycle: op.units_per_cycle || 1,
      scrap_rate_percent: op.scrap_rate_percent || 0,
      is_active: op.is_active !== false,
    });
    const payload = toPayload(newOperation, operations.length + 1);

    // Persist immediately: users close the dialog after "Add" and expect the
    // operation to still be there, without a separate Save click.
    if (routing || finalProductId) {
      setLoading(true);
      setError(null);
      try {
        const res = routing
          ? await fetch(`${API_URL}/api/v1/routings/${routing.id}/operations`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            })
          : await fetch(`${API_URL}/api/v1/routings/`, {
              method: "POST",
              credentials: "include",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                product_id: finalProductId,
                version: 1,
                revision: "1.0",
                is_active: true,
                operations: [...operations, newOperation].map((op, idx) =>
                  toPayload(op, idx + 1)
                ),
              }),
            });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(
            typeof err.detail === "string"
              ? err.detail
              : t("manufacturing.routing.error.addOp")
          );
        }
        if (routingId) {
          await fetchRouting();
        } else {
          await fetchRoutingByProduct(finalProductId);
        }
        onRoutingChanged?.();
      } catch (err) {
        setError(err.message);
        return;
      } finally {
        setLoading(false);
      }
    } else {
      setOperations(
        [
          ...operations,
          {
            ...newOperation,
            work_center_id: parseInt(newOperation.work_center_id),
            work_center_name: workCenter.name,
            work_center_code: workCenter.code,
            hourly_rate: parseFloat(workCenter.total_rate_per_hour) || 0,
          },
        ].sort((a, b) => (a.sequence || 0) - (b.sequence || 0))
      );
    }

    setNewOperation({
      work_center_id: "",
      sequence: operations.length + 2,
      operation_type: "",
      operation_code: "",
      operation_name: "",
      setup_time_minutes: 0,
      run_time_minutes: 0,
      wait_time_minutes: 0,
      move_time_minutes: 0,
      units_per_cycle: 1,
      scrap_rate_percent: 0,
      is_active: true,
    });
    setShowAddOperation(false);
  };

  const removeOperation = async (index) => {
    const operation = operations[index];

    if (operation.id) {
      if (
        !window.confirm(
          t("manufacturing.routing.confirmRemoveOp", {
            name:
              operation.operation_name ||
              operation.operation_code ||
              t("manufacturing.routing.unnamedOp"),
          })
        )
      ) {
        return;
      }

      try {
        setLoading(true);
        const res = await fetch(
          `${API_URL}/api/v1/routings/operations/${operation.id}`,
          {
            method: "DELETE",
            credentials: "include",
          }
        );

        if (!res.ok) {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(
            errorData.detail ||
              t("manufacturing.routing.error.deleteOp", { status: res.status })
          );
        }

        setOperations((prev) => prev.filter((_, i) => i !== index));
        setOperationMaterials((prev) => {
          const next = { ...prev };
          delete next[operation.id];
          return next;
        });
        setError(null);
        onRoutingChanged?.();
      } catch (err) {
        setError(err.message || t("manufacturing.routing.error.removeOp"));
        console.error("Failed to remove operation:", err);
      } finally {
        setLoading(false);
      }
    } else {
      setOperations((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const updateOperation = (index, field, value) => {
    const updated = [...operations];
    updated[index] = { ...updated[index], [field]: value };
    setOperations(updated);
  };

  const toggleOperationExpanded = (operationId) => {
    setExpandedOperations((prev) => ({
      ...prev,
      [operationId]: !prev[operationId],
    }));
  };

  const getOperationTypeFilter = (op) => {
    if (!op?.operation_name) return 'all';
    const name = op.operation_name.toLowerCase();
    if (name.includes('fdm') || name.includes('print')) return 'material';
    if (name.includes('assembl')) return 'component';
    if (name.includes('pack') || name.includes('ship')) return 'supply';
    return 'all';
  };

  const handleAddMaterial = (operationId) => {
    const op = operations.find((o) => o.id === operationId) || null;
    setSelectedOperationId(operationId);
    setSelectedOperation(op);
    setSelectedMaterial(null);
    setMaterialModalOpen(true);
  };

  const handleEditMaterial = (operationId, material) => {
    const op = operations.find((o) => o.id === operationId) || null;
    setSelectedOperationId(operationId);
    setSelectedOperation(op);
    setSelectedMaterial(material);
    setMaterialModalOpen(true);
  };

  const handleMaterialSave = (savedMaterial) => {
    if (savedMaterial === null) {
      // Material was deleted
      setOperationMaterials((prev) => ({
        ...prev,
        [selectedOperationId]: (prev[selectedOperationId] || []).filter(
          (m) => m.id !== selectedMaterial?.id
        ),
      }));
    } else if (selectedMaterial) {
      // Material was updated
      setOperationMaterials((prev) => ({
        ...prev,
        [selectedOperationId]: (prev[selectedOperationId] || []).map((m) =>
          m.id === savedMaterial.id ? savedMaterial : m
        ),
      }));
    } else {
      // New material was added
      setOperationMaterials((prev) => ({
        ...prev,
        [selectedOperationId]: [
          ...(prev[selectedOperationId] || []),
          savedMaterial,
        ],
      }));
    }
    onRoutingChanged?.();
  };

  const totalSetup = operations.reduce(
    (sum, op) => sum + (parseFloat(op.setup_time_minutes) || 0),
    0
  );
  const totalRun = operations.reduce(
    (sum, op) => sum + (parseFloat(op.run_time_minutes) || 0),
    0
  );
  const totalCost = operations.reduce((sum, op) => {
    let laborCost;
    if (op.calculated_cost != null) {
      laborCost = parseFloat(op.calculated_cost);
    } else {
      // Fallback for newly-added operations not yet saved to backend.
      // Uses work center total_rate (rate overrides not applied until save).
      const totalMinutes = (parseFloat(op.setup_time_minutes) || 0) + (parseFloat(op.run_time_minutes) || 0);
      const rate = parseFloat(op.hourly_rate) || 0;
      laborCost = (totalMinutes / 60) * rate;
    }
    // Sum per-unit material costs from operationMaterials state.
    // Skip batch/order materials to match backend routing total.
    const mats = op.id ? operationMaterials[op.id] || [] : [];
    const materialCost = mats
      .filter((m) => !m.quantity_per || m.quantity_per.toLowerCase() === "unit")
      .reduce((s, m) => s + parseFloat(m.extended_cost || 0), 0);
    return sum + laborCost + materialCost;
  }, 0);

  const needsProductSelection =
    !selectedProductId && !productId && !routingId && !routing;

  return (
    <div data-zh-skip>
      {/* Header — shown in modal mode only */}
      {!embedded && (
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-white">
            {routing
              ? t("manufacturing.routing.titleEdit", {
                  name: routing.code || routing.name,
                })
              : t("manufacturing.routing.titleCreate")}
          </h2>
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-white"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded">
          {error}
        </div>
      )}

      {/* Product Selection (if needed) */}
      {needsProductSelection && (
        <div className="mb-6 p-4 bg-gray-800 rounded-lg border border-gray-700">
          <label className="block text-sm font-medium text-gray-300 mb-2">
            {t("manufacturing.routing.selectProduct")}
          </label>
          <RoutingProductSearch
            products={productList}
            value={selectedProductId}
            onChange={(nextProductId) => {
              setSelectedProductId(nextProductId);
              if (nextProductId) {
                fetchRoutingByProduct(nextProductId);
              }
            }}
          />
          <p className="text-xs text-gray-500 mt-2">
            {t("manufacturing.routing.selectProductHint")}
          </p>
        </div>
      )}

      {/* Editor content — shown when product is selected or routing exists */}
      {!needsProductSelection && (
        <>
          {/* Template Selection */}
          {!routing && templates.length > 0 && (
            <div className="mb-6 p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
              <h4 className="font-semibold mb-3 text-blue-400">
                {t("manufacturing.routing.applyTemplateSection")}
              </h4>
              <div className="flex gap-2">
                <select
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  className="flex-1 px-3 py-2 bg-gray-800 border border-gray-700 rounded text-white"
                >
                  <option value="">
                    {t("manufacturing.routing.selectTemplate")}
                  </option>
                  {templates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {t("manufacturing.routing.templateOption", {
                        code: tpl.code,
                        name: tpl.name,
                        count: tpl.operation_count,
                      })}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleApplyTemplate}
                  disabled={!selectedTemplate || loading}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {t("manufacturing.routing.applyTemplate")}
                </button>
              </div>
            </div>
          )}

          {/* Modeling files — available after routing is persisted */}
          <RoutingModelFiles routingId={routing?.id || routingId || null} />

          {/* Operations */}
          <div className="mb-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">
                {t("manufacturing.routing.operationsTitle")}
              </h3>
              <button
                onClick={() => setShowAddOperation(true)}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                {t("manufacturing.routing.addOperation")}
              </button>
            </div>

            {operations.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                {t("manufacturing.routing.emptyOperations")}
              </div>
            ) : (
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-gray-800 border-b border-gray-700">
                    <th className="border border-gray-700 p-2 text-left text-gray-300">
                      {t("manufacturing.routing.col.seq")}
                    </th>
                    <th className="border border-gray-700 p-2 text-left text-gray-300">
                      {t("manufacturing.routing.col.operation")}
                    </th>
                    <th className="border border-gray-700 p-2 text-left text-gray-300">
                      {t("manufacturing.routing.col.workCenter")}
                    </th>
                    <th className="border border-gray-700 p-2 text-right text-gray-300">
                      {t("manufacturing.routing.col.setup")}
                    </th>
                    <th className="border border-gray-700 p-2 text-right text-gray-300">
                      {t("manufacturing.routing.col.run")}
                    </th>
                    <th className="border border-gray-700 p-2 text-right text-gray-300">
                      {t("manufacturing.routing.col.cost")}
                    </th>
                    <th className="border border-gray-700 p-2 text-center text-gray-300">
                      {t("manufacturing.routing.col.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {operations.map((op, index) => (
                    <OperationRow
                      key={op.id || index}
                      op={op}
                      index={index}
                      materials={
                        op.id ? operationMaterials[op.id] || [] : []
                      }
                      isExpanded={op.id && expandedOperations[op.id]}
                      loading={loading}
                      operationTypes={operationTypes}
                      operations={operations}
                      onToggleExpand={toggleOperationExpanded}
                      onUpdateOperation={updateOperation}
                      onRemoveOperation={removeOperation}
                      onAddMaterial={handleAddMaterial}
                      onEditMaterial={handleEditMaterial}
                    />
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-800 font-semibold border-t border-gray-700">
                    <td
                      colSpan="3"
                      className="border border-gray-700 p-2 text-right text-gray-300"
                    >
                      {t("manufacturing.routing.total")}
                    </td>
                    <td className="border border-gray-700 p-2 text-right text-white">
                      {t("manufacturing.routing.totalMinutes", {
                        value: totalSetup.toFixed(1),
                      })}
                    </td>
                    <td className="border border-gray-700 p-2 text-right text-white">
                      {t("manufacturing.routing.totalMinutes", {
                        value: totalRun.toFixed(1),
                      })}
                    </td>
                    <td className="border border-gray-700 p-2 text-right text-white">
                      ${totalCost.toFixed(2)}
                    </td>
                    <td className="border border-gray-700"></td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          {/* Add Operation Form */}
          {showAddOperation && (
            <AddOperationForm
              workCenters={workCenters}
              operationTypes={operationTypes}
              newOperation={newOperation}
              onOperationChange={setNewOperation}
              onAdd={addOperation}
              onCancel={() => setShowAddOperation(false)}
            />
          )}

          {/* Repeated next to Save: the top banner is often scrolled out of view */}
          {error && (
            <div className="mb-3 p-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded">
              {error}
            </div>
          )}

          {/* Actions — Cancel hidden in embedded mode, Save always available */}
          <div className="flex justify-end gap-3 pt-4 border-t">
            {!embedded && (
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 border rounded-md hover:bg-gray-50"
                disabled={loading}
              >
                {t("manufacturing.routing.cancel")}
              </button>
            )}
            <button
              onClick={handleSave}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              disabled={loading || operations.length === 0}
            >
              {loading
                ? t("manufacturing.routing.saving")
                : routing
                  ? t("manufacturing.routing.update")
                  : t("manufacturing.routing.create")}
            </button>
          </div>
        </>
      )}

      {/* Operation Material Modal */}
      <OperationMaterialModal
        isOpen={materialModalOpen}
        onClose={() => {
          setMaterialModalOpen(false);
          setSelectedMaterial(null);
          setSelectedOperation(null);
        }}
        operationId={selectedOperationId}
        operation={selectedOperation}
        defaultTypeFilter={getOperationTypeFilter(selectedOperation)}
        material={selectedMaterial}
        onSave={handleMaterialSave}
      />
    </div>
  );
}
