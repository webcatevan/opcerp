/**
 * AdminPayments - Payment Management Dashboard
 *
 * Features:
 * - Payment dashboard with KPIs
 * - Payment history with filtering
 * - Record new payments
 * - Record refunds
 * - Outstanding balance tracking
 */
import { useState, useEffect } from "react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../components/Toast";
import { useI18n } from "../../hooks/useI18n";
import { useLocale } from "../../contexts/LocaleContext";
import EmptyState from "../../components/EmptyState";
import RecordPaymentModal from "../../components/payments/RecordPaymentModal";
import { PAYMENT_COLORS as statusColors } from "../../lib/statusColors.js";
import { useFormatCurrency } from "../../hooks/useFormatCurrency";

const PAYMENT_METHOD_KEYS = {
  cash: "payments.method.cash",
  check: "payments.method.check",
  credit_card: "payments.method.creditCard",
  paypal: "payments.method.paypal",
  stripe: "payments.method.stripe",
  venmo: "payments.method.venmo",
  zelle: "payments.method.zelle",
  wire: "payments.method.wire",
  other: "payments.method.other",
};

const PAYMENT_TYPE_KEYS = {
  payment: "payments.type.payment",
  refund: "payments.type.refund",
};

const PAYMENT_STATUS_KEYS = {
  completed: "payments.status.completed",
  pending: "payments.status.pending",
  voided: "payments.status.voided",
  failed: "payments.status.failed",
};

export default function AdminPayments() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const { locale } = useLocale();
  // State
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [payments, setPayments] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 0,
  });
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [isRefund, setIsRefund] = useState(false);

  // Filters
  const [filters, setFilters] = useState({
    search: "",
    paymentMethod: "",
    paymentType: "",
    fromDate: "",
    toDate: "",
  });

  useEffect(() => {
    fetchDashboard();
    fetchPayments();
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [
    pagination.page,
    filters.fromDate,
    filters.toDate,
    filters.status,
    filters.method,
  ]);

  const methodLabel = (method) => {
    const key = PAYMENT_METHOD_KEYS[method];
    return key ? t(key) : method;
  };

  const typeLabel = (type) => {
    const key = PAYMENT_TYPE_KEYS[type];
    return key ? t(key) : type;
  };

  const statusLabel = (status) => {
    const key = PAYMENT_STATUS_KEYS[status];
    return key ? t(key) : status;
  };

  const fetchDashboard = async () => {
    try {
      const data = await api.get("/api/v1/payments/dashboard");
      setDashboard(data);
    } catch {
      // Non-critical: Dashboard stats fetch failure - payment list still works
    }
  };

  const fetchPayments = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: pagination.page,
        page_size: 25,
      });

      if (filters.search) params.append("search", filters.search);
      if (filters.paymentMethod)
        params.append("payment_method", filters.paymentMethod);
      if (filters.paymentType)
        params.append("payment_type", filters.paymentType);
      if (filters.fromDate) params.append("from_date", filters.fromDate);
      if (filters.toDate) params.append("to_date", filters.toDate);

      const data = await api.get(`/api/v1/payments?${params}`);
      setPayments(data.items);
      setPagination({
        page: data.page,
        total: data.total,
        totalPages: data.total_pages,
      });
    } catch {
      toast.error(t("payments.toast.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleVoidPayment = async (paymentId, paymentNumber) => {
    if (!confirm(t("payments.confirm.void", { number: paymentNumber })))
      return;

    try {
      await api.del(`/api/v1/payments/${paymentId}`);
      toast.success(t("payments.toast.voided"));
      fetchPayments();
      fetchDashboard();
    } catch (err) {
      toast.error(err.message || t("payments.toast.voidFailed"));
    }
  };

  const handlePaymentRecorded = () => {
    setShowPaymentModal(false);
    setIsRefund(false);
    fetchPayments();
    fetchDashboard();
    toast.success(
      isRefund ? t("payments.toast.refundRecorded") : t("payments.toast.recorded"),
    );
  };

  const formatCurrency = useFormatCurrency();

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString(locale || "en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const paymentCountLabel = (count) =>
    t(count === 1 ? "payments.stats.paymentOne" : "payments.stats.paymentMany", {
      count,
    });

  const orderCountLabel = (count) =>
    t(count === 1 ? "payments.stats.orderOne" : "payments.stats.orderMany", {
      count,
    });

  return (
    <div className="p-6 max-w-7xl mx-auto" data-zh-skip>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("payments.title")}</h1>
          <p className="text-gray-400 text-sm">{t("payments.subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setIsRefund(true);
              setShowPaymentModal(true);
            }}
            className="px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-400 rounded-lg font-medium flex items-center gap-2"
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
                d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"
              />
            </svg>
            {t("payments.recordRefund")}
          </button>
          <button
            onClick={() => {
              setIsRefund(false);
              setShowPaymentModal(true);
            }}
            className="px-4 py-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white rounded-lg font-medium flex items-center gap-2"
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
                d="M12 6v6m0 0v6m0-6h6m-6 0H6"
              />
            </svg>
            {t("payments.recordPayment")}
          </button>
        </div>
      </div>

      {/* Dashboard Stats */}
      {dashboard && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {/* Today */}
          <div className="bg-gray-800/50 border border-gray-700 rounded-xl p-4">
            <div className="text-gray-400 text-xs uppercase tracking-wide mb-1">
              {t("payments.stats.today")}
            </div>
            <div className="text-2xl font-bold text-white">
              {formatCurrency(dashboard.amount_today)}
            </div>
            <div className="text-sm text-gray-500">
              {paymentCountLabel(dashboard.payments_today)}
            </div>
          </div>

          {/* This Week */}
          <div className="bg-gray-800/50 border border-gray-700 rounded-xl p-4">
            <div className="text-gray-400 text-xs uppercase tracking-wide mb-1">
              {t("payments.stats.thisWeek")}
            </div>
            <div className="text-2xl font-bold text-white">
              {formatCurrency(dashboard.amount_this_week)}
            </div>
            <div className="text-sm text-gray-500">
              {paymentCountLabel(dashboard.payments_this_week)}
            </div>
          </div>

          {/* This Month */}
          <div className="bg-gray-800/50 border border-gray-700 rounded-xl p-4">
            <div className="text-gray-400 text-xs uppercase tracking-wide mb-1">
              {t("payments.stats.thisMonth")}
            </div>
            <div className="text-2xl font-bold text-green-400">
              {formatCurrency(dashboard.amount_this_month)}
            </div>
            <div className="text-sm text-gray-500">
              {paymentCountLabel(dashboard.payments_this_month)}
            </div>
          </div>

          {/* Outstanding */}
          <div className="bg-gray-800/50 border border-gray-700 rounded-xl p-4">
            <div className="text-gray-400 text-xs uppercase tracking-wide mb-1">
              {t("payments.stats.outstanding")}
            </div>
            <div className="text-2xl font-bold text-yellow-400">
              {formatCurrency(dashboard.total_outstanding)}
            </div>
            <div className="text-sm text-gray-500">
              {orderCountLabel(dashboard.orders_with_balance)}
            </div>
          </div>
        </div>
      )}

      {/* Payment Methods Breakdown */}
      {dashboard &&
        dashboard.by_method &&
        Object.keys(dashboard.by_method).length > 0 && (
          <div className="bg-gray-800/50 border border-gray-700 rounded-xl p-4 mb-6">
            <div className="text-gray-400 text-xs uppercase tracking-wide mb-3">
              {t("payments.byMethod")}
            </div>
            <div className="flex flex-wrap gap-4">
              {Object.entries(dashboard.by_method).map(([method, amount]) => (
                <div key={method} className="flex items-center gap-2">
                  <span className="text-gray-400">
                    {methodLabel(method)}:
                  </span>
                  <span className="text-white font-medium">
                    {formatCurrency(amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Filters */}
      <div className="bg-gray-800/50 border border-gray-700 rounded-xl p-4 mb-6">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {/* Search */}
          <div className="col-span-2 md:col-span-1">
            <input
              type="text"
              placeholder={t("payments.searchPlaceholder")}
              value={filters.search}
              onChange={(e) =>
                setFilters({ ...filters, search: e.target.value })
              }
              className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white placeholder-gray-500"
            />
          </div>

          {/* Payment Method */}
          <select
            value={filters.paymentMethod}
            onChange={(e) =>
              setFilters({ ...filters, paymentMethod: e.target.value })
            }
            className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white"
          >
            <option value="">{t("payments.filter.allMethods")}</option>
            {Object.keys(PAYMENT_METHOD_KEYS).map((value) => (
              <option key={value} value={value}>
                {methodLabel(value)}
              </option>
            ))}
          </select>

          {/* Payment Type */}
          <select
            value={filters.paymentType}
            onChange={(e) =>
              setFilters({ ...filters, paymentType: e.target.value })
            }
            className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white"
          >
            <option value="">{t("payments.filter.allTypes")}</option>
            <option value="payment">{t("payments.filter.payments")}</option>
            <option value="refund">{t("payments.filter.refunds")}</option>
          </select>

          {/* Date Range */}
          <input
            type="date"
            value={filters.fromDate}
            onChange={(e) =>
              setFilters({ ...filters, fromDate: e.target.value })
            }
            className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white"
            min="2000-01-01"
            max="2099-12-31"
          />
          <input
            type="date"
            value={filters.toDate}
            onChange={(e) => setFilters({ ...filters, toDate: e.target.value })}
            className="bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white"
            min="2000-01-01"
            max="2099-12-31"
          />
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-gray-800/50 border border-gray-700 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-500">
            {t("payments.loading")}
          </div>
        ) : payments.length === 0 ? (
          (() => {
            const hasActiveFilters = filters.search || filters.paymentMethod || filters.paymentType || filters.fromDate || filters.toDate;
            return hasActiveFilters ? (
              <EmptyState
                icon="filter"
                title={t("payments.empty.filteredTitle")}
                onClearFilters={() => setFilters({ search: "", paymentMethod: "", paymentType: "", fromDate: "", toDate: "" })}
              />
            ) : (
              <EmptyState
                icon="default"
                title={t("payments.empty.title")}
                description={t("payments.empty.description")}
                actionLabel={t("payments.empty.goToOrders")}
                actionTo="/admin/orders"
              />
            );
          })()
        ) : (
          <>
            <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="bg-gray-900/50">
                <tr>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("payments.col.paymentNumber")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("payments.col.order")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("payments.col.amount")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("payments.col.method")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("payments.col.type")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("payments.col.status")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("payments.col.date")}
                  </th>
                  <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("payments.col.actions")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr
                    key={payment.id}
                    className="border-t border-gray-800 hover:bg-gray-800/50"
                  >
                    <td className="py-3 px-4">
                      <span className="text-white font-medium">
                        {payment.payment_number}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <a
                        href={`/admin/orders/${payment.sales_order_id}`}
                        className="text-blue-400 hover:text-blue-300"
                      >
                        {payment.order_number}
                      </a>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          payment.amount < 0 ? "text-red-400" : "text-green-400"
                        }
                      >
                        {formatCurrency(payment.amount)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-gray-400">
                      {methodLabel(payment.payment_method)}
                      {payment.check_number && (
                        <span className="text-gray-500 text-xs ml-1">
                          #{payment.check_number}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          payment.payment_type === "refund"
                            ? "bg-red-500/20 text-red-400"
                            : "bg-blue-500/20 text-blue-400"
                        }`}
                      >
                        {typeLabel(payment.payment_type)}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-1 rounded text-xs ${
                          statusColors[payment.status] ||
                          "bg-gray-500/20 text-gray-400"
                        }`}
                      >
                        {statusLabel(payment.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-gray-500 text-sm">
                      {formatDate(payment.payment_date)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {payment.status === "completed" && (
                        <button
                          onClick={() =>
                            handleVoidPayment(
                              payment.id,
                              payment.payment_number
                            )
                          }
                          className="text-red-400 hover:text-red-300 text-sm"
                        >
                          {t("payments.action.void")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex justify-between items-center px-4 py-3 border-t border-gray-800">
                <div className="text-sm text-gray-500">
                  {t("payments.pagination.showing", {
                    from: (pagination.page - 1) * 25 + 1,
                    to: Math.min(pagination.page * 25, pagination.total),
                    total: pagination.total,
                  })}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      setPagination({
                        ...pagination,
                        page: pagination.page - 1,
                      })
                    }
                    disabled={pagination.page <= 1}
                    className="px-3 py-1 bg-gray-800 text-gray-400 rounded disabled:opacity-50"
                  >
                    {t("payments.pagination.previous")}
                  </button>
                  <button
                    onClick={() =>
                      setPagination({
                        ...pagination,
                        page: pagination.page + 1,
                      })
                    }
                    disabled={pagination.page >= pagination.totalPages}
                    className="px-3 py-1 bg-gray-800 text-gray-400 rounded disabled:opacity-50"
                  >
                    {t("payments.pagination.next")}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Record Payment Modal */}
      {showPaymentModal && (
        <RecordPaymentModal
          isRefund={isRefund}
          onClose={() => {
            setShowPaymentModal(false);
            setIsRefund(false);
          }}
          onSuccess={handlePaymentRecorded}
        />
      )}
    </div>
  );
}
