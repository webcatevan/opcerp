/**
 * SalesOrderCard - Card component for displaying sales order with fulfillment status
 * UI-301 - Week 4 UI Refactor
 */
import React from "react";
import { formatCurrency } from "../../lib/number";
import { formatDate } from "../../utils/formatting";
import { useI18n } from "../../hooks/useI18n";

// Status badge styles per fulfillment state
const STATUS_STYLES = {
  ready_to_ship: "bg-green-100 text-green-800",
  partially_ready: "bg-yellow-100 text-yellow-800",
  blocked: "bg-red-100 text-red-800",
  shipped: "bg-gray-100 text-gray-600",
  cancelled: "bg-gray-100 text-gray-400",
  pending_confirmation: "bg-purple-100 text-purple-800",
};

const STATUS_LABEL_KEYS = {
  ready_to_ship: "orders.status.readyToShip",
  partially_ready: "orders.status.partiallyReady",
  blocked: "orders.status.blocked",
  shipped: "orders.status.shipped",
  cancelled: "orders.status.cancelled",
  pending_confirmation: "orders.status.pendingReview",
};

// Source badge styles
const SOURCE_STYLES = {
  api: "bg-blue-500/20 text-blue-300 border-blue-500/30",
  portal: "bg-purple-500/20 text-purple-300 border-purple-500/30",
  squarespace: "bg-orange-500/20 text-orange-300 border-orange-500/30",
  woocommerce: "bg-violet-500/20 text-violet-300 border-violet-500/30",
};

const SOURCE_LABEL_KEYS = {
  api: "orders.source.api",
  portal: "orders.source.portal",
  squarespace: "orders.source.squarespace",
  woocommerce: "orders.source.woocommerce",
  manual: "orders.source.manual",
  quote: "orders.source.quote",
};

// Sources that don't need a badge (implied by context for admin-originated orders)
const SOURCE_HIDDEN = new Set(["manual", "quote"]);

/**
 * Get progress bar color based on fulfillment percentage
 */
function getProgressColor(percent) {
  if (percent === 100) return "bg-green-500";
  if (percent >= 50) return "bg-yellow-500";
  if (percent > 0) return "bg-orange-500";
  return "bg-red-500";
}

/**
 * SalesOrderCard component
 *
 * @param {Object} props
 * @param {Object} props.order - Sales order data
 * @param {Function} props.onViewDetails - Called with order ID when View Details clicked
 * @param {Function} [props.onShip] - Called with order ID when Ship button clicked
 */
export default function SalesOrderCard({ order, onViewDetails, onShip }) {
  const { t } = useI18n();
  const { fulfillment } = order;
  // Use pending_confirmation status directly if that's the order status
  const state =
    order.status === "pending_confirmation"
      ? "pending_confirmation"
      : fulfillment?.state || "blocked";
  const canShip = fulfillment?.can_ship_complete || fulfillment?.can_ship_partial;
  const percent = fulfillment?.fulfillment_percent ?? 0;

  // Get the order total - handle different field names
  const orderTotal = order.total ?? order.grand_total ?? order.total_price ?? 0;

  const statusText = STATUS_LABEL_KEYS[state]
    ? t(STATUS_LABEL_KEYS[state])
    : state;
  const sourceKey = SOURCE_LABEL_KEYS[order.source];
  const sourceText = sourceKey ? t(sourceKey) : order.source;

  return (
    <div
      className="bg-gray-800 rounded-lg shadow-sm border border-gray-700 p-4 hover:shadow-md transition-shadow"
      data-zh-skip
    >
      {/* Header: Order number, customer, and status badge */}
      <div className="flex justify-between items-start mb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-green-400">{order.order_number}</h3>
            {order.source && !SOURCE_HIDDEN.has(order.source) && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                  SOURCE_STYLES[order.source] ||
                  "bg-gray-500/20 text-gray-300 border-gray-500/30"
                }`}
              >
                {sourceText}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-300">
            {order.customer_name || t("orders.card.noCustomer")}
          </p>
        </div>
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${
            STATUS_STYLES[state] || STATUS_STYLES.blocked
          }`}
        >
          {statusText}
        </span>
      </div>

      {/* Fulfillment Progress Bar */}
      {fulfillment && (
        <div className="mb-3">
          <div className="flex justify-between text-sm text-gray-400 mb-1">
            <span>
              {t("orders.card.linesReady", {
                ready: fulfillment.lines_ready,
                total: fulfillment.lines_total,
              })}
            </span>
            <span>{percent}%</span>
          </div>
          <div
            className="w-full bg-gray-600 rounded-full h-2"
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t("orders.card.progressAria", { percent })}
          >
            <div
              className={`h-2 rounded-full transition-all ${getProgressColor(percent)}`}
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      )}

      {/* Order Details */}
      <div className="text-sm text-gray-400 mb-3 space-y-1">
        <div className="flex justify-between">
          <span>{t("orders.card.orderDate")}</span>
          <span>{formatDate(order.order_date || order.created_at)}</span>
        </div>
        {order.requested_date && (
          <div className="flex justify-between">
            <span>{t("orders.card.requested")}</span>
            <span>{formatDate(order.requested_date)}</span>
          </div>
        )}
        <div className="flex justify-between font-medium text-white">
          <span>{t("orders.card.total")}</span>
          <span>{formatCurrency(orderTotal)}</span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex justify-between items-center pt-3 border-t border-gray-700">
        <button
          onClick={() => onViewDetails(order.id)}
          className="text-sm text-blue-400 hover:text-blue-300 font-medium"
        >
          {t("orders.card.viewDetails")}
        </button>

        {canShip && onShip && state !== "shipped" && state !== "cancelled" && (
          <button
            onClick={() => onShip(order.id)}
            className="px-3 py-1.5 bg-green-600 text-white text-sm font-medium rounded hover:bg-green-700 transition-colors"
          >
            {fulfillment.can_ship_complete
              ? t("orders.card.shipNow")
              : t("orders.card.shipPartial")}
          </button>
        )}
      </div>
    </div>
  );
}
