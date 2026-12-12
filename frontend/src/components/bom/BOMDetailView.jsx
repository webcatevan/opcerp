import { useState, useEffect, useRef } from "react";
import { API_URL } from "../../config/api.js";
import { useToast } from "../Toast";
import { useI18n } from "../../hooks/useI18n";
import Modal from "../Modal";
import PurchaseRequestModal from "./PurchaseRequestModal";
import WorkOrderRequestModal from "./WorkOrderRequestModal";
import ExplodedBOMView from "./ExplodedBOMView";
import BOMLinesList from "./BOMLinesList";
import BOMAddLineForm from "./BOMAddLineForm";
import BOMCostRollupCard from "./BOMCostRollupCard";
import RoutingEditorContent from "../routing/RoutingEditorContent";
import useBOMLines from "./useBOMLines";

export default function BOMDetailView({
  bom,
  onClose,
  onUpdate,
  onCreateProductionOrder,
}) {
  const toast = useToast();
  const { t } = useI18n();
  const [purchaseLine, setPurchaseLine] = useState(null);
  const [workOrderLine, setWorkOrderLine] = useState(null);
  const [routingData, setRoutingData] = useState({
    routing: null,
    operations: [],
    operationMaterials: {},
    laborCost: 0,
    opMaterialsCost: 0,
  });

  const bomLines = useBOMLines({ bom, toast, onUpdate });
  const addLineRef = useRef(null);

  // One-way routing sync: when linked, lines are derived from the routing
  // and can only be changed through the routing editor below.
  const isSynced = !!bom.routing_id;
  const [productRoutings, setProductRoutings] = useState([]);
  const [syncSaving, setSyncSaving] = useState(false);

  async function loadProductRoutings() {
    try {
      const res = await fetch(
        `${API_URL}/api/v1/routings?product_id=${bom.product_id}`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setProductRoutings((data || []).filter((r) => !r.is_template));
      }
    } catch {
      // Non-critical: the selector just stays empty
    }
  }

  async function saveRoutingLink(routingId) {
    setSyncSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/admin/bom/${bom.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ routing_id: routingId }),
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        toast.error(
          t("bom.toast.routingLinkFailed", {
            error: errorData.detail || res.status,
          })
        );
        return;
      }
      const updated = await res.json();
      if (updated.routing_sync_error) {
        toast.error(
          t("bom.toast.routingSyncFailed", {
            error: updated.routing_sync_error,
          })
        );
      } else {
        toast.success(
          routingId
            ? t("bom.toast.routingSyncEnabled")
            : t("bom.toast.routingSyncDisabled")
        );
      }
      onUpdate?.();
    } catch (err) {
      toast.error(
        t("bom.toast.routingLinkFailed", {
          error: err.message || t("bom.page.networkError"),
        })
      );
    } finally {
      setSyncSaving(false);
    }
  }

  function handleSyncToggle(checked) {
    if (checked) {
      const target = productRoutings[0];
      if (!target) return;
      if (
        bomLines.lines.length > 0 &&
        !window.confirm(t("bom.detail.confirmEnableSync"))
      ) {
        return;
      }
      saveRoutingLink(target.id);
    } else {
      if (!window.confirm(t("bom.detail.confirmDisableSync"))) {
        return;
      }
      saveRoutingLink(null);
    }
  }

  function handleRoutingSelect(nextValue) {
    const nextId = Number(nextValue);
    if (!nextId || nextId === bom.routing_id) return;
    if (!window.confirm(t("bom.detail.confirmSwitchRouting"))) {
      return;
    }
    saveRoutingLink(nextId);
  }

  async function handleResync() {
    setSyncSaving(true);
    try {
      const res = await fetch(
        `${API_URL}/api/v1/admin/bom/${bom.id}/sync-routing`,
        {
          method: "POST",
          credentials: "include",
        }
      );
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        toast.error(
          t("bom.toast.routingResyncFailed", {
            error: errorData.detail || res.status,
          })
        );
        return;
      }
      const updated = await res.json();
      if (updated.routing_sync_error) {
        toast.error(
          t("bom.toast.routingSyncFailed", {
            error: updated.routing_sync_error,
          })
        );
      } else {
        toast.success(t("bom.toast.routingResynced"));
      }
      onUpdate?.();
    } catch (err) {
      toast.error(
        t("bom.toast.routingResyncFailed", {
          error: err.message || t("bom.page.networkError"),
        })
      );
    } finally {
      setSyncSaving(false);
    }
  }

  // Called by the embedded routing editor after a persisted change.
  function handleRoutingChanged() {
    loadProductRoutings();
    if (isSynced) onUpdate?.();
  }

  // Fetch BOM line data on mount
  useEffect(() => {
    bomLines.fetchInitialLineData();
    loadProductRoutings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bom.id, bom.product_id]);

  useEffect(() => {
    if (bomLines.showAddLine) {
      addLineRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [bomLines.showAddLine]);

  const routingMaterialsEmphasis = t("bom.detail.routingMaterialsEmphasis");
  const routingMaterialsBody = t("bom.detail.routingMaterialsBody");
  const routingMaterialsEmphasisIdx = routingMaterialsBody.indexOf(
    routingMaterialsEmphasis
  );

  return (
    <div className="space-y-6" data-zh-skip>
      {/* BOM Header Info */}
      <div className="grid grid-cols-2 gap-4 text-sm">
        <div>
          <span className="text-gray-400">{t("bom.detail.code")}</span>
          <span className="text-white ml-2">{bom.code}</span>
        </div>
        <div>
          <span className="text-gray-400">{t("bom.detail.version")}</span>
          <span className="text-white ml-2">
            {bom.version} ({bom.revision})
          </span>
        </div>
        <div>
          <span className="text-gray-400">{t("bom.detail.product")}</span>
          <span className="text-white ml-2">
            {bom.product_name || bom.product?.name || bom.product_id}
          </span>
        </div>
        <div>
          {isSynced && routingData.routing ? (
            // Synced: the routing total already includes the materials, so show it alone.
            <>
              <span className="text-gray-400">{t("bom.detail.totalCost")}</span>
              <span className="text-white ml-2">
                ${routingData.laborCost.toFixed(2)}
              </span>
              <span className="text-gray-500 text-xs ml-2">
                {t("bom.detail.laborPlusMaterials")}
              </span>
            </>
          ) : (
            <>
              <span className="text-gray-400">
                {routingData.routing
                  ? t("bom.detail.materialCost")
                  : t("bom.detail.totalCost")}
              </span>
              <span className="text-white ml-2">
                ${parseFloat(bom.total_cost || 0).toFixed(2)}
              </span>
            </>
          )}
          {!isSynced && routingData.routing && (
            <>
              <span className="text-gray-400 ml-4">
                {t("bom.detail.plusLabor")}
              </span>
              <span className="text-amber-400 ml-1">
                ${routingData.laborCost.toFixed(2)}
              </span>
              {routingData.opMaterialsCost > 0 && (
                <>
                  <span className="text-gray-400 ml-4">
                    {t("bom.detail.plusOpMaterials")}
                  </span>
                  <span className="text-blue-400 ml-1">
                    ${routingData.opMaterialsCost.toFixed(2)}
                  </span>
                </>
              )}
              <span className="text-gray-400 ml-4">
                {t("bom.detail.equalsTotal")}
              </span>
              <span className="text-green-400 ml-1 font-semibold">
                $
                {(
                  parseFloat(bom.total_cost || 0) +
                  routingData.laborCost +
                  routingData.opMaterialsCost
                ).toFixed(2)}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Routing sync */}
      <div className="rounded-lg border border-gray-700 bg-gray-800/40 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-white cursor-pointer select-none">
            <input
              type="checkbox"
              className="w-4 h-4"
              checked={isSynced}
              disabled={
                syncSaving || (!isSynced && productRoutings.length === 0)
              }
              onChange={(e) => handleSyncToggle(e.target.checked)}
            />
            {t("bom.detail.syncFromRouting")}
          </label>
          {isSynced && (
            <>
              <select
                value={bom.routing_id}
                disabled={syncSaving}
                onChange={(e) => handleRoutingSelect(e.target.value)}
                className="bg-gray-800 border border-gray-700 rounded px-2 py-1 text-white text-sm"
                aria-label={t("bom.detail.selectRoutingAria")}
              >
                {!productRoutings.some((r) => r.id === bom.routing_id) && (
                  <option value={bom.routing_id}>
                    {t("bom.detail.routingInactive", { id: bom.routing_id })}
                  </option>
                )}
                {productRoutings.map((r) => (
                  <option key={r.id} value={r.id}>
                    {t("bom.detail.routingOption", {
                      code: r.code,
                      nameSuffix: r.name
                        ? t("bom.detail.routingOptionName", { name: r.name })
                        : "",
                      version: r.version,
                    })}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleResync}
                disabled={syncSaving}
                className="px-3 py-1.5 bg-gray-700 text-white rounded-lg text-sm hover:bg-gray-600 disabled:opacity-50"
              >
                {t("bom.action.resync")}
              </button>
            </>
          )}
        </div>
        {!isSynced && productRoutings.length === 0 && (
          <p className="text-xs text-gray-400">{t("bom.detail.noRoutingYet")}</p>
        )}
        {isSynced && (
          <p className="text-xs text-gray-400">{t("bom.detail.syncedHint")}</p>
        )}
        {isSynced && bom.routing_synced_at && (
          <p className="text-xs text-gray-500">
            {t("bom.detail.lastSynced", {
              datetime: new Date(bom.routing_synced_at).toLocaleString(),
            })}
          </p>
        )}
        {bom.routing_sync_error && (
          <div className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded p-2 space-y-1">
            <p>
              <strong>{t("bom.detail.syncFailedLabel")}</strong>{" "}
              {bom.routing_sync_error}
            </p>
            <p>{t("bom.detail.syncFailedHint")}</p>
          </div>
        )}
      </div>

      {/* Cost Rollup Display */}
      <BOMCostRollupCard costRollup={bomLines.costRollup} />

      {/* Actions */}
      <div className="flex gap-2 flex-wrap">
        {!isSynced && (
          <button
            onClick={() => bomLines.setShowAddLine(true)}
            disabled={bomLines.loading}
            className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50"
          >
            {t("bom.action.addComponent")}
          </button>
        )}
        <button
          onClick={bomLines.fetchExploded}
          disabled={bomLines.loading}
          className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700 disabled:opacity-50 flex items-center gap-1"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 6h16M4 10h16M4 14h16M4 18h16"
            />
          </svg>
          {t("bom.action.explodeBom")}
        </button>
        <button
          onClick={() => onCreateProductionOrder(bom)}
          className="px-3 py-1.5 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-lg text-sm hover:from-orange-500 hover:to-amber-500 flex items-center gap-1"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
            />
          </svg>
          {t("bom.action.createProductionOrder")}
        </button>
      </div>

      {/* Add Line Form — kept next to the button. It used to render below the
          routing editor, so on a short screen the click looked like it did nothing. */}
      {bomLines.showAddLine && (
        <div ref={addLineRef}>
          <BOMAddLineForm
            newLine={bomLines.newLine}
            setNewLine={bomLines.setNewLine}
            products={bomLines.products}
            uoms={bomLines.uoms}
            loading={bomLines.loading}
            onAddLine={bomLines.handleAddLine}
            onCancel={() => bomLines.setShowAddLine(false)}
          />
        </div>
      )}

      {/* Routing Materials Precedence Warning */}
      {!isSynced &&
        routingData.routing &&
        Object.values(routingData.operationMaterials).flat().length > 0 && (
          <div className="bg-gradient-to-r from-amber-600/10 to-orange-600/10 border border-amber-500/30 rounded-lg p-4 mb-4">
            <div className="flex items-start gap-3">
              <svg
                className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <div>
                <h4 className="text-amber-300 font-medium text-sm">
                  {t("bom.detail.routingMaterialsTitle")}
                </h4>
                <p className="text-amber-200/70 text-xs mt-1">
                  {routingMaterialsEmphasisIdx >= 0 ? (
                    <>
                      {routingMaterialsBody.slice(
                        0,
                        routingMaterialsEmphasisIdx
                      )}
                      <strong className="text-amber-200">
                        {routingMaterialsEmphasis}
                      </strong>
                      {routingMaterialsBody.slice(
                        routingMaterialsEmphasisIdx +
                          routingMaterialsEmphasis.length
                      )}
                    </>
                  ) : (
                    routingMaterialsBody
                  )}
                </p>
                <p className="text-amber-200/50 text-xs mt-1">
                  {t("bom.detail.routingMaterialsFallback")}
                </p>
              </div>
            </div>
          </div>
        )}

      {/* BOM Lines Table */}
      <BOMLinesList
        lines={bomLines.lines}
        editingLine={bomLines.editingLine}
        setEditingLine={bomLines.setEditingLine}
        uoms={bomLines.uoms}
        onUpdateLine={bomLines.handleUpdateLine}
        onDeleteLine={bomLines.handleDeleteLine}
        readOnly={isSynced}
      />

      {/* Manufacturing Operations — embedded routing editor.
          Shows the routing this BOM is synced from, not just the product's default one. */}
      <RoutingEditorContent
        productId={bom.product_id}
        routingId={bom.routing_id ?? null}
        isActive={true}
        embedded={true}
        onRoutingDataChange={setRoutingData}
        onRoutingChanged={handleRoutingChanged}
      />

      <div className="flex justify-end pt-4 border-t border-gray-800">
        <button
          onClick={onClose}
          className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
        >
          {t("bom.action.close")}
        </button>
      </div>

      {/* Purchase Request Modal */}
      <Modal
        isOpen={!!purchaseLine}
        onClose={() => setPurchaseLine(null)}
        title={t("bom.detail.purchaseModalTitle")}
        className="w-full max-w-2xl"
      >
        <div className="p-6" data-zh-skip>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-white">
              {t("bom.detail.purchaseModalTitle")}
            </h2>
            <button
              onClick={() => setPurchaseLine(null)}
              className="text-gray-400 hover:text-white p-1"
              aria-label={t("bom.page.closeAria")}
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
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
          {purchaseLine && (
            <PurchaseRequestModal
              line={purchaseLine}
              onClose={() => setPurchaseLine(null)}
              onSuccess={() => {
                setPurchaseLine(null);
                onUpdate && onUpdate();
              }}
            />
          )}
        </div>
      </Modal>

      {/* Work Order Request Modal */}
      <Modal
        isOpen={!!workOrderLine}
        onClose={() => setWorkOrderLine(null)}
        title={t("bom.detail.workOrderModalTitle")}
        className="w-full max-w-2xl"
      >
        <div className="p-6" data-zh-skip>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-white">
              {t("bom.detail.workOrderModalTitle")}
            </h2>
            <button
              onClick={() => setWorkOrderLine(null)}
              className="text-gray-400 hover:text-white p-1"
              aria-label={t("bom.page.closeAria")}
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
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
          {workOrderLine && (
            <WorkOrderRequestModal
              line={workOrderLine}
              onClose={() => setWorkOrderLine(null)}
              onSuccess={() => {
                setWorkOrderLine(null);
                onUpdate && onUpdate();
              }}
            />
          )}
        </div>
      </Modal>

      {/* Exploded BOM View Modal */}
      <Modal
        isOpen={bomLines.showExploded && !!bomLines.explodedData}
        onClose={() => bomLines.setShowExploded(false)}
        title={t("bom.detail.explodedModalTitle")}
        className="w-full max-w-4xl"
      >
        {bomLines.explodedData && (
          <ExplodedBOMView
            explodedData={bomLines.explodedData}
            onClose={() => bomLines.setShowExploded(false)}
          />
        )}
      </Modal>
    </div>
  );
}
