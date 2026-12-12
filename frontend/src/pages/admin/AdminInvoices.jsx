import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../components/Toast";
import { useFormatCurrency } from "../../hooks/useFormatCurrency";
import { useI18n } from "../../hooks/useI18n";
import { useLocale } from "../../contexts/LocaleContext";
import StatCard from "../../components/StatCard";
import EmptyState from "../../components/EmptyState";
import { API_URL } from "../../config/api";
import RecordPaymentModal from "../../components/payments/RecordPaymentModal";
import DiscountSummaryRows from "../../components/discounts/DiscountSummaryRows";
import LineDescription from "../../components/discounts/LineDescription";
import { savedLineGross, savedSummaryRows } from "../../lib/discounts";

const STATUS_TABS = [
  { value: "", labelKey: "invoices.filter.all" },
  { value: "draft", labelKey: "invoices.status.draft" },
  { value: "sent", labelKey: "invoices.status.sent" },
  { value: "paid", labelKey: "invoices.status.paid" },
  { value: "overdue", labelKey: "invoices.status.overdue" },
];

const STATUS_LABEL_KEYS = {
  draft: "invoices.status.draft",
  sent: "invoices.status.sent",
  paid: "invoices.status.paid",
  overdue: "invoices.status.overdue",
  partially_paid: "invoices.status.partiallyPaid",
  void: "invoices.status.void",
  cancelled: "invoices.status.cancelled",
};

const STATUS_STYLES = {
  draft: "bg-gray-500/20 text-gray-400",
  sent: "bg-blue-500/20 text-blue-400",
  paid: "bg-green-500/20 text-green-400",
  overdue: "bg-red-500/20 text-red-400",
  partially_paid: "bg-yellow-500/20 text-yellow-400",
  void: "bg-gray-500/20 text-gray-500",
};

const getInvoiceBalanceDue = (invoice) =>
  invoice?.balance_due ?? invoice?.amount_due ?? 0;

export default function AdminInvoices() {
  const api = useApi();
  const toast = useToast();
  const formatCurrency = useFormatCurrency();
  const { t } = useI18n();
  const { locale } = useLocale();
  const navigate = useNavigate();

  const statusLabel = (value) => {
    const key = STATUS_LABEL_KEYS[value];
    return key ? t(key) : (value || "").replace(/_/g, " ");
  };
  const [searchParams, setSearchParams] = useSearchParams();

  const statusFilter = searchParams.get("status") || "";
  const searchQuery = searchParams.get("search") || "";
  const invoiceIdParam = searchParams.get("invoice") || "";

  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);

  // Detail modal state
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const invoiceDiscountRows = selectedInvoice
    ? savedSummaryRows(selectedInvoice.lines, selectedInvoice, "line_total")
    : [];
  const [detailLoading, setDetailLoading] = useState(false);

  // Payment modal state
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  // Send invoice state
  const [sendingInvoice, setSendingInvoice] = useState(false);

  const fetchInvoices = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("limit", "200");
      if (statusFilter) {
        params.set("status", statusFilter);
      }
      const data = await api.get(`/api/v1/invoices?${params}`);
      setInvoices(data.items || data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      const data = await api.get("/api/v1/invoices/summary");
      setSummary(data);
    } catch {
      // Summary fetch failure is non-critical
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => {
      fetchInvoices();
      fetchSummary();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleViewInvoice = async (invoice) => {
    setDetailLoading(true);
    try {
      const data = await api.get(`/api/v1/invoices/${invoice.id}`);
      setSelectedInvoice(data);
    } catch (err) {
      toast.error(err.message || t("invoices.toast.loadFailed"));
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    const invoiceId = Number(invoiceIdParam);
    if (!invoiceId || selectedInvoice?.id === invoiceId) return;
    let cancelled = false;

    api.get(`/api/v1/invoices/${invoiceId}`)
      .then((data) => {
        if (!cancelled) setSelectedInvoice(data);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err.message || t("invoices.toast.loadFailed"));
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceIdParam]);

  const handleSendInvoice = async () => {
    if (!selectedInvoice) return;
    setSendingInvoice(true);
    try {
      const updated = await api.post(`/api/v1/invoices/${selectedInvoice.id}/send`);
      toast.success(t("invoices.toast.markedSent"));
      setSelectedInvoice(updated);
      fetchInvoices();
      fetchSummary();
    } catch (err) {
      toast.error(err.response?.data?.detail || err.message || t("invoices.toast.markSentFailed"));
    } finally {
      setSendingInvoice(false);
    }
  };

  const handleDownloadPDF = async (invoiceId, invoiceNumber) => {
    try {
      const response = await fetch(`${API_URL}/api/v1/invoices/${invoiceId}/pdf`, {
        credentials: "include",
      });
      if (!response.ok) throw new Error(t("invoices.toast.pdfFailed"));
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${invoiceNumber}.pdf`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.message || t("invoices.toast.pdfFailed"));
    }
  };

  // Client-side search filter
  const filteredInvoices = invoices.filter((inv) => {
    if (!searchQuery) return true;
    const search = searchQuery.toLowerCase();
    return (
      inv.invoice_number?.toLowerCase().includes(search) ||
      inv.customer_name?.toLowerCase().includes(search) ||
      inv.order_number?.toLowerCase().includes(search)
    );
  });

  const handleStatusFilterChange = (newStatus) => {
    const newParams = new URLSearchParams(searchParams);
    if (newStatus) {
      newParams.set("status", newStatus);
    } else {
      newParams.delete("status");
    }
    setSearchParams(newParams);
  };

  const handleSearchChange = (newSearch) => {
    const newParams = new URLSearchParams(searchParams);
    if (newSearch) {
      newParams.set("search", newSearch);
    } else {
      newParams.delete("search");
    }
    setSearchParams(newParams);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString(locale || "en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="space-y-6" data-zh-skip>
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("invoices.title")}</h1>
          <p className="text-gray-400 mt-1">
            {t("invoices.subtitle")}
          </p>
        </div>
        <button
          onClick={() => { fetchInvoices(); fetchSummary(); }}
          disabled={loading}
          className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 disabled:opacity-50"
          title={t("invoices.refreshTitle")}
        >
          {loading ? t("invoices.loading") : t("invoices.refresh")}
        </button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard
          variant="simple"
          title={t("invoices.stats.totalAr")}
          value={formatCurrency(summary?.total_ar || 0)}
          color="primary"
        />
        <StatCard
          variant="simple"
          title={t("invoices.stats.overdue")}
          value={summary?.overdue_count || 0}
          color={summary?.overdue_count > 0 ? "danger" : "success"}
        />
        <StatCard
          variant="simple"
          title={t("invoices.stats.open")}
          value={summary?.open_count || 0}
          color="secondary"
        />
        <StatCard
          variant="simple"
          title={t("invoices.stats.paid30")}
          value={formatCurrency(summary?.paid_last_30_days || 0)}
          color="success"
        />
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-col sm:flex-row gap-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
        <div className="flex gap-1 flex-wrap">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              onClick={() => handleStatusFilterChange(tab.value)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === tab.value
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white"
              }`}
            >
              {t(tab.labelKey)}
            </button>
          ))}
        </div>
        <div className="flex-1">
          <input
            type="text"
            placeholder={t("invoices.searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500"
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400">
          {error}
          <button
            onClick={() => setError(null)}
            className="ml-4 text-red-300 hover:text-white"
          >
            {t("invoices.dismiss")}
          </button>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
        </div>
      )}

      {/* Invoices Table */}
      {!loading && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead className="bg-gray-800/50">
                <tr>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.invoiceNumber")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.orderNumber")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.customer")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.terms")}
                  </th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.dueDate")}
                  </th>
                  <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.total")}
                  </th>
                  <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.paid")}
                  </th>
                  <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.balance")}
                  </th>
                  <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase">
                    {t("invoices.col.status")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    onClick={() => handleViewInvoice(invoice)}
                    className="border-b border-gray-800 hover:bg-gray-800/50 cursor-pointer"
                  >
                    <td className="py-3 px-4 text-white font-mono text-sm">
                      {invoice.invoice_number || "-"}
                    </td>
                    <td className="py-3 px-4 font-mono text-sm">
                      {invoice.sales_order_id ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); navigate(`/admin/orders/${invoice.sales_order_id}`); }}
                          className="text-blue-400 hover:text-blue-300"
                        >
                          {invoice.order_number || invoice.sales_order_id}
                        </button>
                      ) : (
                        <span className="text-gray-300">{invoice.order_number || "-"}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-gray-300">
                      {invoice.customer_name || "-"}
                    </td>
                    <td className="py-3 px-4 text-gray-400 text-sm">
                      {invoice.payment_terms || "-"}
                    </td>
                    <td className="py-3 px-4 text-gray-300 text-sm">
                      {formatDate(invoice.due_date)}
                    </td>
                    <td className="py-3 px-4 text-right text-white">
                      {formatCurrency(invoice.total || 0)}
                    </td>
                    <td className="py-3 px-4 text-right text-emerald-400">
                      {formatCurrency(invoice.amount_paid || 0)}
                    </td>
                    <td className="py-3 px-4 text-right text-white font-medium">
                      {formatCurrency(getInvoiceBalanceDue(invoice))}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-1 rounded-full text-xs ${
                          STATUS_STYLES[invoice.status] || STATUS_STYLES.draft
                        }`}
                      >
                        {statusLabel(invoice.status)}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredInvoices.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-4">
                      {invoices.length === 0 ? (
                        <EmptyState
                          icon="orders"
                          title={t("invoices.empty.title")}
                          description={t("invoices.empty.description")}
                          actionLabel={t("invoices.empty.goToOrders")}
                          actionTo="/admin/orders"
                        />
                      ) : (
                        <EmptyState
                          icon="filter"
                          title={t("invoices.empty.filteredTitle")}
                          onClearFilters={() => setSearchParams({})}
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

      {/* Invoice Detail Modal */}
      {(selectedInvoice || detailLoading) && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20">
            <div
              className="fixed inset-0 bg-black/70"
              onClick={() => {
                setSelectedInvoice(null);
                setShowPaymentModal(false);
              }}
            />
            <div className="relative bg-gray-900 border border-gray-700 rounded-xl shadow-xl max-w-3xl w-full mx-auto p-6 max-h-[90vh] overflow-y-auto">
              {detailLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                </div>
              ) : selectedInvoice ? (
                <>
                  {/* Modal Header */}
                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <h3 className="text-lg font-semibold text-white">
                        {selectedInvoice.invoice_number}
                      </h3>
                      <div className="flex items-center gap-3 mt-1">
                        <span
                          className={`px-2 py-1 rounded-full text-xs ${
                            STATUS_STYLES[selectedInvoice.status] || STATUS_STYLES.draft
                          }`}
                        >
                          {statusLabel(selectedInvoice.status)}
                        </span>
                        {selectedInvoice.payment_terms && (
                          <span className="text-sm text-gray-400">
                            {t("invoices.detail.terms", { terms: selectedInvoice.payment_terms })}
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedInvoice(null);
                        setShowPaymentModal(false);
                      }}
                      className="text-gray-400 hover:text-white p-1"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>

                  {/* Invoice Dates */}
                  <div className="grid grid-cols-3 gap-4 mb-6 text-sm">
                    <div>
                      <span className="text-gray-400">{t("invoices.detail.invoiceDate")}</span>
                      <p className="text-white">{formatDate(selectedInvoice.invoice_date)}</p>
                    </div>
                    <div>
                      <span className="text-gray-400">{t("invoices.detail.dueDate")}</span>
                      <p className="text-white">{formatDate(selectedInvoice.due_date)}</p>
                    </div>
                    <div>
                      <span className="text-gray-400">{t("invoices.detail.orderNumber")}</span>
                      {selectedInvoice.sales_order_id ? (
                        <button
                          onClick={() => navigate(`/admin/orders/${selectedInvoice.sales_order_id}`)}
                          className="block text-blue-400 hover:text-blue-300 font-mono"
                        >
                          {selectedInvoice.order_number || selectedInvoice.sales_order_id}
                        </button>
                      ) : (
                        <p className="text-white">{selectedInvoice.order_number || "-"}</p>
                      )}
                    </div>
                  </div>

                  {/* Customer Info */}
                  {(selectedInvoice.customer_name || selectedInvoice.billing_address) && (
                    <div className="bg-gray-800 rounded-lg p-4 mb-6">
                      <h4 className="text-sm font-medium text-gray-300 mb-2">{t("invoices.detail.customer")}</h4>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="text-white">{selectedInvoice.customer_name || "-"}</p>
                          {selectedInvoice.customer_company && (
                            <p className="text-gray-400">{selectedInvoice.customer_company}</p>
                          )}
                        </div>
                        {selectedInvoice.billing_address && (
                          <div>
                            <p className="text-gray-400 whitespace-pre-line">
                              {selectedInvoice.billing_address}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Line Items */}
                  {selectedInvoice.lines && selectedInvoice.lines.length > 0 && (
                    <div className="mb-6">
                      <h4 className="text-sm font-medium text-gray-300 mb-2">{t("invoices.detail.lineItems")}</h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead className="bg-gray-800/50">
                            <tr>
                              <th className="text-left py-2 px-3 text-xs font-medium text-gray-400 uppercase">
                                {t("invoices.detail.sku")}
                              </th>
                              <th className="text-left py-2 px-3 text-xs font-medium text-gray-400 uppercase">
                                {t("invoices.detail.description")}
                              </th>
                              <th className="text-right py-2 px-3 text-xs font-medium text-gray-400 uppercase">
                                {t("invoices.detail.qty")}
                              </th>
                              <th className="text-right py-2 px-3 text-xs font-medium text-gray-400 uppercase">
                                {t("invoices.detail.unitPrice")}
                              </th>
                              <th className="text-right py-2 px-3 text-xs font-medium text-gray-400 uppercase">
                                {t("invoices.detail.lineTotal")}
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedInvoice.lines.map((line, idx) => (
                              <tr key={line.id || idx} className="border-b border-gray-800">
                                <td className="py-2 px-3 text-gray-300 font-mono">
                                  {line.sku || "-"}
                                </td>
                                <td className="py-2 px-3 text-white">
                                  {line.description || line.product_name || "-"}
                                  <LineDescription text={line.long_description} line={line} />
                                </td>
                                <td className="py-2 px-3 text-right text-gray-300">
                                  {line.quantity}
                                </td>
                                <td className="py-2 px-3 text-right text-gray-300">
                                  {formatCurrency(line.unit_price || 0)}
                                </td>
                                <td className="py-2 px-3 text-right text-white">
                                  {formatCurrency(
                                    line.total || savedLineGross(line, "line_total") || 0
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Totals */}
                  <div className="bg-gray-800 rounded-lg p-4 mb-6">
                    <div className="space-y-2 text-sm">
                      {/* Invoices from discounted quotes/orders list the
                          discounts above a discounted Subtotal, like the PDF. */}
                      <DiscountSummaryRows
                        rows={invoiceDiscountRows}
                        className="flex justify-between"
                        format={formatCurrency}
                      />
                      <div className="flex justify-between">
                        <span className="text-gray-400">{t("invoices.detail.subtotal")}</span>
                        <span className="text-white">
                          {formatCurrency(
                            invoiceDiscountRows.length
                              ? parseFloat(selectedInvoice.subtotal || 0) -
                                  parseFloat(selectedInvoice.discount_amount || 0)
                              : selectedInvoice.subtotal || 0
                          )}
                        </span>
                      </div>
                      {!invoiceDiscountRows.length && parseFloat(selectedInvoice.discount_amount || 0) > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-400">{t("invoices.detail.discount")}</span>
                          <span className="text-red-400">
                            -{formatCurrency(selectedInvoice.discount_amount)}
                          </span>
                        </div>
                      )}
                      {parseFloat(selectedInvoice.tax_amount || 0) > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-400">{t("invoices.detail.tax")}</span>
                          <span className="text-white">
                            {formatCurrency(selectedInvoice.tax_amount)}
                          </span>
                        </div>
                      )}
                      {parseFloat(selectedInvoice.shipping_amount || 0) > 0 && (
                        <div className="flex justify-between">
                          <span className="text-gray-400">{t("invoices.detail.shipping")}</span>
                          <span className="text-white">
                            {formatCurrency(selectedInvoice.shipping_amount)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-gray-700 pt-2 font-medium">
                        <span className="text-white">{t("invoices.detail.total")}</span>
                        <span className="text-white">
                          {formatCurrency(selectedInvoice.total || 0)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400">{t("invoices.detail.amountPaid")}</span>
                        <span className="text-emerald-400">
                          {formatCurrency(selectedInvoice.amount_paid || 0)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-gray-700 pt-2 font-semibold">
                        <span className="text-white">{t("invoices.detail.balanceDue")}</span>
                        <span className={parseFloat(getInvoiceBalanceDue(selectedInvoice)) > 0 ? "text-red-400" : "text-green-400"}>
                          {formatCurrency(getInvoiceBalanceDue(selectedInvoice))}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Customer-facing notes carried from the quote/order */}
                  {selectedInvoice.notes && (
                    <div className="bg-gray-800 rounded-lg p-4 mb-6">
                      <h4 className="text-sm font-medium text-gray-400 mb-2">{t("invoices.detail.notes")}</h4>
                      <p className="text-sm text-white whitespace-pre-line">{selectedInvoice.notes}</p>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-3 pt-4 border-t border-gray-800">
                    {selectedInvoice.sales_order_id && (
                      <button
                        onClick={() => navigate(`/admin/orders/${selectedInvoice.sales_order_id}`)}
                        className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 flex items-center gap-2"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                        {t("invoices.action.viewOrder")}
                      </button>
                    )}
                    {selectedInvoice.status === "draft" && (
                      <button
                        onClick={handleSendInvoice}
                        disabled={sendingInvoice}
                        title={t("invoices.action.markSentTitle")}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                        </svg>
                        {sendingInvoice ? t("invoices.action.marking") : t("invoices.action.markSent")}
                      </button>
                    )}
                    {selectedInvoice.status !== "paid" && selectedInvoice.status !== "cancelled" && (
                      <button
                        onClick={() => setShowPaymentModal(true)}
                        className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {t("invoices.action.recordPayment")}
                      </button>
                    )}
                    <button
                      onClick={() => handleDownloadPDF(selectedInvoice.id, selectedInvoice.invoice_number)}
                      className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 flex items-center gap-2"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      {t("invoices.action.downloadPdf")}
                    </button>
                  </div>

                </>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Record Payment Modal — shared component, same path as OrderDetail/AdminPayments */}
      {showPaymentModal && selectedInvoice && (
        <RecordPaymentModal
          orderId={selectedInvoice.sales_order_id}
          invoiceId={selectedInvoice.id}
          invoiceBalanceDue={getInvoiceBalanceDue(selectedInvoice)}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={async () => {
            setShowPaymentModal(false);
            toast.success(t("invoices.toast.paymentRecorded"));
            // Refresh invoice details and list
            try {
              const updated = await api.get(`/api/v1/invoices/${selectedInvoice.id}`);
              setSelectedInvoice(updated);
            } catch {
              setSelectedInvoice(null);
            setShowPaymentModal(false);
            }
            fetchInvoices();
            fetchSummary();
          }}
        />
      )}
    </div>
  );
}
