/**
 * ProductionQueueList - List view of production orders with inline operations
 *
 * Shows all POs with their operations, status, time estimates, and material status.
 * Click a row to open the detail/action modal.
 */
import { useState, useEffect } from 'react';
import { API_URL } from '../../config/api';
import { formatDuration } from '../../utils/formatting';
import { PRODUCTION_ORDER_BADGE_CONFIGS } from '../../lib/statusColors.js';
import { normalizeList } from '../../lib/normalizeList';
import { useI18n } from '../../hooks/useI18n';
import { useLocale } from '../../contexts/LocaleContext';
import ElapsedTimer from './ElapsedTimer';
import EmptyState from '../EmptyState';

/**
 * Status badge component
 */
function StatusBadge({ status }) {
  const { t } = useI18n();
  const config = PRODUCTION_ORDER_BADGE_CONFIGS[status] || PRODUCTION_ORDER_BADGE_CONFIGS.draft;
  const statusKey = `production.status.${status}`;
  const translated = t(statusKey);
  const label = translated !== statusKey ? translated : config.label;

  return (
    <span className={`px-2 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
      {label}
    </span>
  );
}

/**
 * Operations chain - shows all ops as connected status indicators
 */
function OperationsChain({ operations }) {
  const { t } = useI18n();

  if (!operations || operations.length === 0) {
    return <span className="text-[var(--ink-4)] text-sm">{t('production.queue.noOperations')}</span>;
  }

  const statusIcons = {
    pending: { icon: '○', color: 'text-[var(--ink-3)]' },
    queued: { icon: '◐', color: 'text-[var(--ink-2)]' },
    running: { icon: '●', color: 'text-[var(--status-amber)] animate-pulse' },
    complete: { icon: '✓', color: 'text-[var(--status-green)]' },
    skipped: { icon: '⊘', color: 'text-[var(--status-amber)]' },
  };

  const opStatusLabel = (opStatus) => {
    const key = `production.opStatus.${opStatus}`;
    const translated = t(key);
    return translated !== key ? translated : t('production.opStatus.pending');
  };

  return (
    <div className="flex items-center gap-1">
      {operations.map((op, idx) => {
        const config = statusIcons[op.status] || statusIcons.pending;
        const opLabel = op.operation_code || t('production.queue.opLabel', { sequence: op.sequence });
        const statusLabel = opStatusLabel(op.status);
        const tooltip = op.resource_name
          ? t('production.queue.opOnResource', { op: opLabel, status: statusLabel, resource: op.resource_name })
          : t('production.queue.opStatusOnly', { op: opLabel, status: statusLabel });

        return (
          <div key={op.id} className="flex items-center">
            <span
              className={`${config.color} cursor-default`}
              title={tooltip}
              role="img"
              aria-label={tooltip}
            >
              {config.icon}
            </span>
            {idx < operations.length - 1 && (
              <span className="text-[var(--ink-4)] mx-0.5">→</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Materials status indicator
 */
function MaterialsStatus({ materials }) {
  const { t } = useI18n();

  if (!materials || materials.length === 0) {
    return <span className="text-[var(--ink-4)] text-sm">—</span>;
  }

  const ready = materials.filter(m => m.status === 'allocated' || m.status === 'consumed').length;
  const total = materials.length;
  const hasBlocking = materials.some(m => m.status === 'unavailable' || m.status === 'pending');

  return (
    <span className={`text-sm ${hasBlocking ? 'text-[var(--status-red)]' : ready === total ? 'text-[var(--status-green)]' : 'text-[var(--status-amber)]'}`}>
      {t('production.queue.readyCount', { ready, total })}
      {hasBlocking && <span className="ml-1 text-[var(--status-red)]">!</span>}
    </span>
  );
}

/**
 * Calculate total estimated time from operations
 */
function calculateTotalTime(operations) {
  if (!operations || operations.length === 0) return 0;
  return operations.reduce((sum, op) => {
    return sum + (parseFloat(op.planned_setup_minutes) || 0) + (parseFloat(op.planned_run_minutes) || 0);
  }, 0);
}

/**
 * Single row in the production queue
 *
 * SCHED-3: When order.status === 'released', shows a light "Dispatch" affordance
 * button at the end of the row.  Clicking it calls onDispatch(order, firstPendingOp)
 * so the parent can open the OperationSchedulerModal prefilled.
 *
 * #781: orders that have produced something to scrap (in progress, completed, or
 * held for QC) show a "Scrap" affordance that calls onScrap(order) so the parent
 * can open the ScrapOrderModal — previously the modal was mounted but unreachable.
 */
function ProductionQueueRow({ order, operations, onRowClick, onDispatch, onScrap, onSplit, onComplete, onQC }) {
  const { t } = useI18n();
  const { locale } = useLocale();
  const totalMinutes = calculateTotalTime(operations);

  // Gather all materials from all operations
  const allMaterials = operations?.flatMap(op => op.materials || []) || [];

  // Check for running operation
  const runningOp = operations?.find(op => op.status === 'running');

  // SCHED-3: first pending op for dispatch affordance
  const firstPendingOp = operations?.find(op => op.status === 'pending') ?? null;

  // #781: scrap is meaningful once production has yielded units — WIP in
  // progress, finished goods received at completion, or goods held after a QC
  // failure.  draft/released have nothing made yet; scrapped/cancelled are done.
  const canScrap = ['in_progress', 'complete', 'qc_hold', 'short'].includes(order.status);

  // #858: Split/Complete/QC modals were mounted on the page but nothing ever
  // opened them. Split follows the service guard (draft/scheduled/released,
  // >1 unit); Complete is the bulk order-level action for WIP; QC uses the
  // backend-computed guard (is_ready_for_qc) plus held orders awaiting
  // re-inspection.
  const canSplit = ['draft', 'scheduled', 'released'].includes(order.status)
    && (order.quantity_ordered || 0) > 1;
  const canComplete = order.status === 'in_progress';
  const canQC = order.status === 'qc_hold' || order.is_ready_for_qc === true;

  return (
    <tr
      className={`border-b border-[var(--rule-hair)] cursor-pointer transition-colors ${
        runningOp
          ? 'bg-[var(--status-amber-tint)] hover:bg-[var(--status-amber)]/25 border-l-2 border-l-[var(--status-amber)]'
          : 'hover:bg-[var(--paper-sunk)]'
      }`}
      onClick={() => onRowClick(order)}
    >
      {/* Order Code */}
      <td className="px-4 py-3">
        <div className="font-mono text-[var(--ink)]">{order.code}</div>
        {order.sales_order_code && (
          <div className="text-xs text-[var(--ink-3)]">{t('production.queue.soPrefix', { code: order.sales_order_code })}</div>
        )}
      </td>

      {/* Product */}
      <td className="px-4 py-3">
        <div className="text-[var(--ink)]">{order.product_name || order.product?.name || t('production.queue.unknownProduct')}</div>
        <div className="text-xs text-[var(--ink-4)]">{t('production.queue.qty', { count: order.quantity_ordered })}</div>
      </td>

      {/* Operations */}
      <td className="px-4 py-3">
        <OperationsChain operations={operations} />
      </td>

      {/* Estimated Time / Running Timer */}
      <td className="px-4 py-3">
        {runningOp ? (
          <div className="flex flex-col">
            <ElapsedTimer
              startTime={runningOp.actual_start}
              className="text-[var(--status-amber)] text-sm"
            />
            <span className="text-[var(--ink-4)] text-xs">{t('production.queue.running')}</span>
          </div>
        ) : (
          <span className="text-[var(--ink-2)] font-mono text-sm">
            {totalMinutes > 0 ? formatDuration(totalMinutes) : '—'}
          </span>
        )}
      </td>

      {/* Materials */}
      <td className="px-4 py-3">
        <MaterialsStatus materials={allMaterials} />
      </td>

      {/* Status */}
      <td className="px-4 py-3">
        <StatusBadge status={order.status} />
      </td>

      {/* Due Date */}
      <td className="px-4 py-3 text-right">
        {order.due_date ? (
          <span className="text-[var(--ink-3)] text-sm">
            {new Date(order.due_date).toLocaleDateString(locale || 'en-US')}
          </span>
        ) : (
          <span className="text-[var(--ink-4)] text-sm">—</span>
        )}
      </td>

      {/* Row actions: Dispatch (SCHED-3), Split/Complete/QC (#858), Scrap (#781).
          Status-gating keeps this to at most two buttons per row. */}
      <td className="px-4 py-3 text-right">
        <div className="flex items-center justify-end gap-1">
          {order.status === 'released' && firstPendingOp && onDispatch && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDispatch(order, firstPendingOp);
              }}
              className="text-xs text-[var(--ink-2)] hover:text-[var(--ink)] border border-[var(--rule-hair)] hover:border-[var(--ink-4)] rounded px-2 py-1 transition-colors"
              title={t('production.queue.dispatchTitle')}
            >
              {t('production.queue.dispatch')}
            </button>
          )}
          {canSplit && onSplit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSplit(order);
              }}
              className="text-xs text-[var(--ink-2)] hover:text-[var(--ink)] border border-[var(--rule-hair)] hover:border-[var(--ink-4)] rounded px-2 py-1 transition-colors"
              title={t('production.queue.splitTitle')}
            >
              {t('production.queue.split')}
            </button>
          )}
          {canComplete && onComplete && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onComplete(order);
              }}
              className="text-xs text-[var(--ink-2)] hover:text-[var(--ink)] border border-[var(--rule-hair)] hover:border-[var(--ink-4)] rounded px-2 py-1 transition-colors"
              title={t('production.queue.completeTitle')}
            >
              {t('production.queue.complete')}
            </button>
          )}
          {canQC && onQC && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQC(order);
              }}
              className="text-xs text-[var(--ink-2)] hover:text-[var(--ink)] border border-[var(--rule-hair)] hover:border-[var(--ink-4)] rounded px-2 py-1 transition-colors"
              title={t('production.queue.qcTitle')}
            >
              {t('production.queue.qc')}
            </button>
          )}
          {canScrap && onScrap && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onScrap(order);
              }}
              className="text-xs text-[var(--status-red)] hover:bg-[var(--status-red-tint)] border border-[var(--status-red)]/30 hover:border-[var(--status-red)]/50 rounded px-2 py-1 transition-colors"
              title={t('production.queue.scrapTitle')}
            >
              {t('production.queue.scrap')}
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

/**
 * Main ProductionQueueList component
 */
export default function ProductionQueueList({
  orders,
  onOrderClick,
  loading,
  filters,
  onFiltersChange,
  onCreateOrder,
  onDispatch,
  onScrap,
  onSplit,
  onComplete,
  onQC,
}) {
  const { t } = useI18n();
  const [operationsMap, setOperationsMap] = useState({});
  const [loadingOps, setLoadingOps] = useState(false);
  const [workCenters, setWorkCenters] = useState([]);

  const statusFilterOptions = [
    { value: 'draft', labelKey: 'production.status.draft' },
    { value: 'released', labelKey: 'production.status.released' },
    { value: 'in_progress', labelKey: 'production.status.in_progress' },
    { value: 'complete', labelKey: 'production.status.complete' },
    { value: 'short', labelKey: 'production.status.short' },
  ];

  // Fetch work centers on mount
  useEffect(() => {
    const fetchWorkCenters = async () => {
      try {
        const res = await fetch(`${API_URL}/api/v1/work-centers`, {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          setWorkCenters(normalizeList(data, ["work_centers", "workCenters"]).items);
        }
      } catch { // err unused
        // Non-critical
      }
    };
    fetchWorkCenters();
  }, []);

  // Fetch operations for all orders
  useEffect(() => {
    if (!orders || orders.length === 0) return;

    const fetchAllOperations = async () => {
      setLoadingOps(true);

      const newOpsMap = {};

      try {
        // Fetch operations for each order (batch in parallel, max 5 at a time)
        const batchSize = 5;
        for (let i = 0; i < orders.length; i += batchSize) {
          const batch = orders.slice(i, i + batchSize);
          await Promise.all(
            batch.map(async (order) => {
              try {
                const res = await fetch(
                  `${API_URL}/api/v1/production-orders/${order.id}/operations`,
                  { credentials: "include" }
                );
                if (res.ok) {
                  const data = await res.json();
                  newOpsMap[order.id] = data.operations || data || [];
                }
              } catch {
                // Skip failed fetches
              }
            })
          );
        }
      } catch (err) {
        console.error("Failed to fetch operations batch:", err);
      }

      setOperationsMap(newOpsMap);
      setLoadingOps(false);
    };

    fetchAllOperations();
  }, [orders]);

  // Filter orders
  const filteredOrders = orders?.filter((order) => {
    // Status filter
    if (filters?.status && filters.status !== 'all') {
      if (filters.status === 'active') {
        // Active = not complete and not short
        if (order.status === 'complete' || order.status === 'short') return false;
      } else {
        if (order.status !== filters.status) return false;
      }
    }

    // Search filter
    if (filters?.search) {
      const search = filters.search.toLowerCase();
      const matchesCode = order.code?.toLowerCase().includes(search);
      const matchesProduct = order.product_name?.toLowerCase().includes(search) ||
                            order.product?.name?.toLowerCase().includes(search);
      const matchesSO = order.sales_order_code?.toLowerCase().includes(search);
      if (!matchesCode && !matchesProduct && !matchesSO) return false;
    }

    // Work center filter - show orders with any operation in selected work center
    if (filters?.workCenter && filters.workCenter !== 'all') {
      const ops = operationsMap[order.id] || [];
      const hasMatchingOp = ops.some(
        op => op.work_center_id === parseInt(filters.workCenter) ||
              op.work_center_code === filters.workCenter
      );
      if (!hasMatchingOp) return false;
    }

    return true;
  }) || [];

  // Sort orders: in_progress first, then by priority (lower = higher), then by due date
  const sortedOrders = [...filteredOrders].sort((a, b) => {
    // In progress orders first
    const aInProgress = a.status === 'in_progress' ? 0 : 1;
    const bInProgress = b.status === 'in_progress' ? 0 : 1;
    if (aInProgress !== bInProgress) return aInProgress - bInProgress;

    // Then by priority (lower number = higher priority)
    const aPriority = a.priority ?? 5;
    const bPriority = b.priority ?? 5;
    if (aPriority !== bPriority) return aPriority - bPriority;

    // Then by due date (earliest first, null goes last)
    const aDue = a.due_date ? new Date(a.due_date).getTime() : Infinity;
    const bDue = b.due_date ? new Date(b.due_date).getTime() : Infinity;
    return aDue - bDue;
  });

  if (loading) {
    return (
      <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl p-8" data-zh-skip>
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--orange)]"></div>
          <span className="ml-3 text-[var(--ink-3)]">{t('production.queue.loading')}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl shadow-[var(--shadow-pop)] overflow-hidden relative" data-zh-skip>
      {/* Filters */}
      <div className="p-4 border-b border-[var(--rule-hair)] flex gap-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder={t('production.queue.searchPlaceholder')}
            value={filters?.search || ''}
            onChange={(e) => onFiltersChange?.({ ...filters, search: e.target.value })}
            className="w-full bg-[var(--paper)] border border-[var(--rule-hair)] rounded-lg px-4 py-2 text-[var(--ink)] placeholder-[var(--ink-4)]"
          />
        </div>
        <select
          value={filters?.status || 'active'}
          onChange={(e) => onFiltersChange?.({ ...filters, status: e.target.value })}
          className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-lg px-4 py-2 text-[var(--ink)]"
        >
          <option value="active">{t('production.queue.filterActive')}</option>
          <option value="all">{t('production.queue.filterAll')}</option>
          {statusFilterOptions.map(({ value, labelKey }) => (
            <option key={value} value={value}>{t(labelKey)}</option>
          ))}
        </select>
        <select
          value={filters?.workCenter || 'all'}
          onChange={(e) => onFiltersChange?.({ ...filters, workCenter: e.target.value })}
          className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-lg px-4 py-2 text-[var(--ink)]"
        >
          <option value="all">{t('production.queue.filterAllWc')}</option>
          {workCenters.map((wc) => (
            <option key={wc.id} value={wc.id}>
              {wc.name || wc.code}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-[var(--paper-sunk)] text-left">
              <th className="px-4 py-3 text-[var(--ink-3)] font-medium text-sm">{t('production.queue.col.order')}</th>
              <th className="px-4 py-3 text-[var(--ink-3)] font-medium text-sm">{t('production.queue.col.product')}</th>
              <th className="px-4 py-3 text-[var(--ink-3)] font-medium text-sm">{t('production.queue.col.operations')}</th>
              <th className="px-4 py-3 text-[var(--ink-3)] font-medium text-sm">{t('production.queue.col.estTime')}</th>
              <th className="px-4 py-3 text-[var(--ink-3)] font-medium text-sm">{t('production.queue.col.materials')}</th>
              <th className="px-4 py-3 text-[var(--ink-3)] font-medium text-sm">{t('production.queue.col.status')}</th>
              <th className="px-4 py-3 text-[var(--ink-3)] font-medium text-sm text-right">{t('production.queue.col.due')}</th>
              <th className="px-4 py-3 text-[var(--ink-3)] font-medium text-sm text-right"></th>
            </tr>
          </thead>
          <tbody>
            {sortedOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-4">
                  {filters?.search || (filters?.status && filters.status !== 'all') || (filters?.workCenter && filters.workCenter !== 'all') ? (
                    <EmptyState
                      icon="filter"
                      tone="workbench"
                      title={t('production.queue.emptyFiltered')}
                      onClearFilters={() => onFiltersChange && onFiltersChange({ search: '', status: 'all', workCenter: 'all' })}
                    />
                  ) : (
                    <EmptyState
                      icon="production"
                      tone="workbench"
                      title={t('production.queue.emptyTitle')}
                      description={t('production.queue.emptyDescription')}
                      actionLabel={t('production.queue.createOrder')}
                      onAction={onCreateOrder}
                    />
                  )}
                </td>
              </tr>
            ) : (
              sortedOrders.map((order) => (
                <ProductionQueueRow
                  key={order.id}
                  order={order}
                  operations={operationsMap[order.id] || []}
                  onRowClick={onOrderClick}
                  onDispatch={onDispatch}
                  onScrap={onScrap}
                  onSplit={onSplit}
                  onComplete={onComplete}
                  onQC={onQC}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Loading operations overlay - shows on top of table */}
      {loadingOps && (
        <div className="absolute inset-0 bg-[var(--paper)]/80 flex items-center justify-center z-10 rounded-xl">
          <div className="flex items-center gap-3 px-4 py-3 bg-[var(--paper)] rounded-lg border border-[var(--rule-hair)] shadow-[var(--shadow-pop)]">
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-[var(--orange)] border-t-transparent"></div>
            <span className="text-[var(--ink-2)] text-sm font-medium">{t('production.queue.loadingOps')}</span>
          </div>
        </div>
      )}

      {/* Summary footer */}
      {sortedOrders.length > 0 && (
        <div className="px-4 py-3 border-t border-[var(--rule-hair)] text-sm text-[var(--ink-4)] flex justify-between">
          <span>
            {sortedOrders.length === 1
              ? t('production.queue.orderOne', { count: sortedOrders.length })
              : t('production.queue.orderMany', { count: sortedOrders.length })}
          </span>
          <span>
            {t('production.queue.inProgressCount', {
              count: sortedOrders.filter(o => o.status === 'in_progress').length,
            })}
          </span>
        </div>
      )}
    </div>
  );
}
