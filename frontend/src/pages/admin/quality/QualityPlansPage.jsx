import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../../../hooks/useApi";
import { useToast } from "../../../components/Toast";
import { useI18n } from "../../../hooks/useI18n";
import Modal from "../../../components/Modal";
import QualityPlanEditor from "../../../components/QualityPlanEditor";

/**
 * QualityPlansPage — manage per-product (and template) quality plans. PR-5b (#784).
 *
 * Plans configure WHAT to inspect; they drive the QC measurement form when the
 * company Quality mode is "full" (see the dial in System Settings). They are
 * harmless to author in any mode — a banner explains when they take effect.
 */
export default function QualityPlansPage() {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();

  const [plans, setPlans] = useState([]);
  const [productLabels, setProductLabels] = useState({});
  const [policy, setPolicy] = useState(null);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [editing, setEditing] = useState(null); // {} = new, plan = edit, null = closed
  const [confirmPlan, setConfirmPlan] = useState(null);
  const [deactivating, setDeactivating] = useState(false);

  // Monotonic request id: only the newest fetchPlans invocation may write state.
  // Toggling "Show inactive" (and concurrent deactivate/onSaved re-fetches) can
  // overlap, and apiClient retries network/5xx with backoff, so responses can
  // resolve out of order — without this guard an older response could win.
  const reqIdRef = useRef(0);

  const fetchPlans = useCallback(async () => {
    const myId = ++reqIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await api.get(
        `/api/v1/quality-plans?include_inactive=${includeInactive}`
      );
      if (myId !== reqIdRef.current) return; // superseded by a newer fetch
      const list = Array.isArray(data) ? data : data.items || [];
      setPlans(list);

      // Resolve product labels for product-scoped plans (best effort).
      const ids = [
        ...new Set(
          list.filter((p) => p.product_id != null).map((p) => p.product_id)
        ),
      ];
      if (ids.length) {
        const settled = await Promise.allSettled(
          ids.map((id) => api.get(`/api/v1/items/${id}`))
        );
        if (myId !== reqIdRef.current) return; // superseded during label fetch
        setProductLabels((prev) => {
          const next = { ...prev };
          settled.forEach((r, i) => {
            if (r.status === "fulfilled") {
              next[ids[i]] = `${r.value.sku} — ${r.value.name}`;
            }
          });
          return next;
        });
      }
    } catch (err) {
      if (myId !== reqIdRef.current) return;
      setError(err?.message || t("quality.plans.loadFailed"));
    } finally {
      if (myId === reqIdRef.current) setLoading(false);
    }
  }, [api, includeInactive, t]);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  useEffect(() => {
    let active = true;
    api
      .get("/api/v1/quality/policy")
      .then((p) => {
        if (active) setPolicy(p);
      })
      .catch(() => {
        /* policy banner is informational; ignore failures */
      });
    return () => {
      active = false;
    };
  }, [api]);

  const handleDeactivate = async () => {
    if (!confirmPlan) return;
    setDeactivating(true);
    try {
      await api.del(`/api/v1/quality-plans/${confirmPlan.id}`);
      toast.success(t("quality.plans.toast.deactivated"));
      setConfirmPlan(null);
      fetchPlans();
    } catch (err) {
      toast.error(err?.message || t("quality.plans.toast.deactivateFailed"));
    } finally {
      setDeactivating(false);
    }
  };

  const scopeLabel = (p) =>
    p.is_template
      ? t("quality.plans.scope.template")
      : productLabels[p.product_id] ||
        t("quality.plans.scope.product", { id: p.product_id });

  return (
    <div className="p-6 space-y-6" data-zh-skip>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">
            {t("quality.plans.title")}
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            {t("quality.plans.subtitle")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing({})}
          className="px-4 py-2 rounded-md text-sm font-medium bg-cyan-600 text-white hover:bg-cyan-500"
        >
          {t("quality.plans.new")}
        </button>
      </div>

      {/* Mode banner — plans only drive inspection in "full" mode */}
      {policy && !policy.plan_driven && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 text-amber-300 text-sm">
          {t("quality.plans.modeBannerBefore")}{" "}
          <span className="font-semibold">{policy.mode}</span>
          {t("quality.plans.modeBannerMid")}{" "}
          <span className="font-semibold">{t("quality.plans.modeBannerFull")}</span>{" "}
          {t("quality.plans.modeBannerAfter")}{" "}
          <Link to="/admin/settings" className="underline">
            {t("quality.plans.systemSettings")}
          </Link>{" "}
          {t("quality.plans.modeBannerEnd")}
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center justify-between">
        <label className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
            className="rounded border-[var(--border-subtle)]"
          />
          {t("quality.plans.showInactive")}
        </label>
        <span className="text-xs text-[var(--text-muted)]">
          {plans.length === 1
            ? t("quality.plans.count", { count: plans.length })
            : t("quality.plans.countPlural", { count: plans.length })}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm"
        >
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-[var(--bg-card)] rounded-lg border border-[var(--border-subtle)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-[var(--text-muted)] text-sm">
            {t("quality.plans.loading")}
          </div>
        ) : plans.length === 0 ? (
          <div className="p-8 text-center text-[var(--text-muted)] text-sm">
            {t("quality.plans.empty")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left">
                  <th className="px-4 py-2 text-[var(--text-muted)] font-medium">
                    {t("quality.plans.col.code")}
                  </th>
                  <th className="px-4 py-2 text-[var(--text-muted)] font-medium">
                    {t("quality.plans.col.name")}
                  </th>
                  <th className="px-4 py-2 text-[var(--text-muted)] font-medium">
                    {t("quality.plans.col.scope")}
                  </th>
                  <th className="px-4 py-2 text-[var(--text-muted)] font-medium">
                    {t("quality.plans.col.rev")}
                  </th>
                  <th className="px-4 py-2 text-[var(--text-muted)] font-medium text-right">
                    {t("quality.plans.col.characteristics")}
                  </th>
                  <th className="px-4 py-2 text-[var(--text-muted)] font-medium">
                    {t("quality.plans.col.status")}
                  </th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {plans.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-secondary)]">
                    <td className="px-4 py-2 font-mono text-[var(--text-primary)]">
                      {p.code}
                    </td>
                    <td className="px-4 py-2 text-[var(--text-primary)]">
                      {p.name}
                    </td>
                    <td className="px-4 py-2">
                      {p.is_template ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-purple-500/20 text-purple-300 border border-purple-500/30">
                          {t("quality.plans.scope.template")}
                        </span>
                      ) : (
                        <span className="text-[var(--text-secondary)]">
                          {scopeLabel(p)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-[var(--text-secondary)]">
                      {t("quality.plans.versionRev", {
                        version: p.version,
                        revision: p.revision,
                      })}
                    </td>
                    <td className="px-4 py-2 text-right text-[var(--text-secondary)]">
                      {p.characteristics?.length ?? 0}
                    </td>
                    <td className="px-4 py-2">
                      {p.is_active ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-500/20 text-green-400 border border-green-500/30">
                          {t("quality.plans.status.active")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-500/20 text-gray-400 border border-gray-500/30">
                          {t("quality.plans.status.inactive")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditing(p)}
                        className="text-xs px-2 py-1 rounded-md text-cyan-400 hover:bg-[var(--bg-secondary)]"
                      >
                        {t("quality.plans.action.edit")}
                      </button>
                      {p.is_active && (
                        <button
                          type="button"
                          onClick={() => setConfirmPlan(p)}
                          className="text-xs px-2 py-1 rounded-md text-[var(--text-muted)] hover:text-red-400"
                        >
                          {t("quality.plans.action.deactivate")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <QualityPlanEditor
          plan={editing.id ? editing : null}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            fetchPlans();
          }}
        />
      )}

      {confirmPlan && (
        <Modal
          isOpen
          onClose={() => !deactivating && setConfirmPlan(null)}
          disableClose={deactivating}
          title={t("quality.plans.confirm.title")}
          className="w-full max-w-md"
        >
          <div className="p-6 space-y-4" data-zh-skip>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              {t("quality.plans.confirm.heading")}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {t("quality.plans.confirm.body", {
                code: confirmPlan.code,
                name: confirmPlan.name,
              })}
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmPlan(null)}
                disabled={deactivating}
                className="px-4 py-2 rounded-md text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] disabled:opacity-50"
              >
                {t("quality.plans.confirm.cancel")}
              </button>
              <button
                type="button"
                onClick={handleDeactivate}
                disabled={deactivating}
                className="px-4 py-2 rounded-md text-sm font-medium bg-red-600 text-white hover:bg-red-500 disabled:opacity-50"
              >
                {deactivating
                  ? t("quality.plans.confirm.deactivating")
                  : t("quality.plans.confirm.deactivate")}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
