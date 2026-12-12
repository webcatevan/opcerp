import { useState, useEffect, useCallback } from "react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../../components/Toast";
import { useFeatureFlags } from "../../hooks/useFeatureFlags";
import { useI18n } from "../../hooks/useI18n";

const STATUS_COLORS = {
  pending: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  approved: "bg-green-500/20 text-green-400 border-green-500/30",
  denied: "bg-red-500/20 text-red-400 border-red-500/30",
  revoked: "bg-orange-500/20 text-orange-400 border-orange-500/30",
};

export default function AdminAccessRequests() {
  const toast = useToast();
  const api = useApi();
  const { t } = useI18n();
  const { isPro, loading: flagsLoading } = useFeatureFlags();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("pending");
  const [actionLoading, setActionLoading] = useState(null);
  const [setupLink, setSetupLink] = useState(null);

  const statusLabel = (status) => t(`accessRequests.status.${status}`);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const params = filter ? `?status=${filter}` : "";
      const data = await api.get(`/api/v1/pro/portal/admin/access-requests${params}`);
      setRequests(data);
    } catch (err) {
      toast.error(t("accessRequests.toast.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [api, filter, toast, t]);

  // Clear setup link banner when filter changes (approved request may not be visible)
  useEffect(() => setSetupLink(null), [filter]);

  useEffect(() => {
    if (isPro && !flagsLoading) {
      fetchRequests();
    }
  }, [isPro, flagsLoading, fetchRequests]);

  const handleApprove = async (id) => {
    setActionLoading(id);
    try {
      const result = await api.post(`/api/v1/pro/portal/admin/access-requests/${id}/approve`, {});
      toast.success(t("accessRequests.toast.approved"));
      setSetupLink({ id, url: result.setup_url, email: result.message, token: result.setup_token });
      await fetchRequests();
    } catch (err) {
      toast.error(err?.message || t("accessRequests.toast.approveFailed"));
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeny = async (id) => {
    if (!window.confirm(t("accessRequests.toast.confirmDeny"))) return;
    setActionLoading(id);
    try {
      await api.post(`/api/v1/pro/portal/admin/access-requests/${id}/deny`, {});
      toast.success(t("accessRequests.toast.denied"));
      await fetchRequests();
    } catch (err) {
      toast.error(err?.message || t("accessRequests.toast.denyFailed"));
    } finally {
      setActionLoading(null);
    }
  };

  const handleResend = async (id) => {
    setActionLoading(id);
    try {
      const result = await api.post(`/api/v1/pro/portal/admin/access-requests/${id}/resend`, {});
      toast.success(t("accessRequests.toast.resendSuccess"));
      setSetupLink({ id, url: result.setup_url, token: result.setup_token });
      await fetchRequests();
    } catch (err) {
      toast.error(err?.message || t("accessRequests.toast.resendFailed"));
    } finally {
      setActionLoading(null);
    }
  };

  const handleRevoke = async (id) => {
    if (!window.confirm(t("accessRequests.toast.confirmRevoke"))) return;
    setActionLoading(id);
    try {
      await api.post(`/api/v1/pro/portal/admin/access-requests/${id}/revoke`, {});
      toast.success(t("accessRequests.toast.revoked"));
      setSetupLink(null);
      await fetchRequests();
    } catch (err) {
      toast.error(err?.message || t("accessRequests.toast.revokeFailed"));
    } finally {
      setActionLoading(null);
    }
  };

  const copySetupLink = async () => {
    if (!setupLink) return;
    // Use the full URL from the API if PORTAL_PUBLIC_URL is configured,
    // otherwise fall back to constructing from window.location.origin
    const fullUrl = setupLink.url.startsWith("http")
      ? setupLink.url
      : `${window.location.origin}${setupLink.url}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      toast.success(t("accessRequests.toast.linkCopied"));
    } catch {
      toast.error(t("accessRequests.toast.copyFailed"));
    }
  };

  // -- PRO gate --
  if (flagsLoading) {
    return (
      <div className="flex items-center justify-center h-64" data-zh-skip>
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
      </div>
    );
  }

  if (!isPro) {
    return (
      <div className="space-y-6" data-zh-skip>
        <div>
          <h1 className="text-2xl font-bold text-white">{t("accessRequests.title")}</h1>
          <p className="text-gray-400 mt-1">
            {t("accessRequests.subtitle")}
          </p>
        </div>
        <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-6 text-center">
          <svg className="w-12 h-12 text-blue-400 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <h3 className="text-lg font-semibold text-white mb-2">{t("accessRequests.proFeature.title")}</h3>
          <p className="text-gray-400 mb-4">
            {t("accessRequests.proFeature.description")}
          </p>
          <a href="/pricing" className="inline-block bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg transition-colors">
            {t("accessRequests.proFeature.upgrade")}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-zh-skip>
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">{t("accessRequests.title")}</h1>
        <p className="text-sm text-gray-400 mt-1">
          {t("accessRequests.subtitle")}
        </p>
      </div>

      {/* Setup Link Banner */}
      {setupLink && (
        <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-400">{t("accessRequests.setupLink.title")}</p>
              <p className="text-xs text-green-400/80 mt-1">
                {t("accessRequests.setupLink.hint")}
              </p>
              <code className="text-xs text-green-300 mt-1 block bg-green-500/10 px-2 py-1 rounded break-all">
                {setupLink.url.startsWith("http") ? setupLink.url : `${window.location.origin}${setupLink.url}`}
              </code>
            </div>
            <div className="flex gap-2">
              <button
                onClick={copySetupLink}
                className="px-3 py-1.5 text-xs bg-green-600 hover:bg-green-700 text-white rounded transition-colors"
              >
                {t("accessRequests.setupLink.copy")}
              </button>
              <button
                onClick={() => setSetupLink(null)}
                className="px-3 py-1.5 text-xs bg-gray-600 hover:bg-gray-700 text-white rounded transition-colors"
              >
                {t("accessRequests.setupLink.dismiss")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-2">
        {["pending", "approved", "denied", "revoked", ""].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 text-xs rounded-md border transition-colors ${
              filter === f
                ? "bg-blue-600 border-blue-500 text-white"
                : "bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-500"
            }`}
          >
            {f === "" ? t("accessRequests.filter.all") : statusLabel(f)}
          </button>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
        </div>
      )}

      {/* Empty state */}
      {!loading && requests.length === 0 && (
        <div className="bg-gray-800 rounded-lg p-8 text-center">
          <p className="text-gray-400">
            {filter
              ? t("accessRequests.empty.filtered", { status: statusLabel(filter) })
              : t("accessRequests.empty.none")}
          </p>
        </div>
      )}

      {/* Request cards */}
      {!loading && requests.length > 0 && (
        <div className="space-y-3">
          {requests.map((req) => (
            <div
              key={req.id}
              className="bg-gray-800 border border-gray-700 rounded-lg p-4"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {req.business_name}
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-xs rounded-full border ${
                        STATUS_COLORS[req.status] || "bg-gray-700 text-gray-400"
                      }`}
                    >
                      {statusLabel(req.status) || req.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-gray-400">
                    <div>
                      <span className="text-gray-500">{t("accessRequests.field.contact")}</span>{" "}
                      <span className="text-gray-300">{req.contact_name}</span>
                    </div>
                    <div>
                      <span className="text-gray-500">{t("accessRequests.field.email")}</span>{" "}
                      <span className="text-gray-300">{req.contact_email}</span>
                    </div>
                    {req.contact_phone && (
                      <div>
                        <span className="text-gray-500">{t("accessRequests.field.phone")}</span>{" "}
                        <span className="text-gray-300">{req.contact_phone}</span>
                      </div>
                    )}
                    {(req.city || req.state) && (
                      <div>
                        <span className="text-gray-500">{t("accessRequests.field.location")}</span>{" "}
                        <span className="text-gray-300">
                          {[req.city, req.state, req.zip_code].filter(Boolean).join(", ")}
                        </span>
                      </div>
                    )}
                  </div>

                  {req.message && (
                    <div className="mt-2 text-xs text-gray-400 bg-gray-900 rounded p-2">
                      <span className="text-gray-500">{t("accessRequests.field.message")} </span>
                      {req.message}
                    </div>
                  )}

                  {req.admin_notes && (
                    <div className="mt-2 text-xs text-blue-400 bg-blue-500/10 rounded p-2">
                      <span className="text-blue-500">{t("accessRequests.field.admin")} </span>
                      {req.admin_notes}
                    </div>
                  )}

                  <div className="mt-2 text-xs text-gray-500">
                    {t("accessRequests.submitted", {
                      date: new Date(req.created_at).toLocaleDateString(),
                      time: new Date(req.created_at).toLocaleTimeString(),
                    })}
                    {req.setup_token_used && (
                      <span className="ml-2 text-green-500">{t("accessRequests.accountCreated")}</span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                {req.status === "pending" && (
                  <div className="flex gap-2 ml-4 flex-shrink-0">
                    <button
                      onClick={() => handleApprove(req.id)}
                      disabled={actionLoading === req.id}
                      className="px-3 py-1.5 text-xs bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded transition-colors"
                    >
                      {actionLoading === req.id ? "..." : t("accessRequests.action.approve")}
                    </button>
                    <button
                      onClick={() => handleDeny(req.id)}
                      disabled={actionLoading === req.id}
                      className="px-3 py-1.5 text-xs bg-red-600/20 hover:bg-red-600/40 disabled:opacity-50 text-red-400 border border-red-600/30 rounded transition-colors"
                    >
                      {t("accessRequests.action.deny")}
                    </button>
                  </div>
                )}
                {req.status === "approved" && (
                  <div className="flex gap-2 ml-4 flex-shrink-0">
                    {!req.setup_token_used && (
                      <button
                        onClick={() => handleResend(req.id)}
                        disabled={actionLoading === req.id}
                        className="px-3 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded transition-colors"
                      >
                        {actionLoading === req.id ? "..." : t("accessRequests.action.resendInvite")}
                      </button>
                    )}
                    <button
                      onClick={() => handleRevoke(req.id)}
                      disabled={actionLoading === req.id}
                      className="px-3 py-1.5 text-xs bg-orange-600/20 hover:bg-orange-600/40 disabled:opacity-50 text-orange-400 border border-orange-600/30 rounded transition-colors"
                    >
                      {actionLoading === req.id ? "..." : t("accessRequests.action.revokeAccess")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
