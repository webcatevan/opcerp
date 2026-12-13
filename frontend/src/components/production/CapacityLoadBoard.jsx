import { useCallback, useEffect, useState } from "react";
import { useApi } from "../../hooks/useApi";
import { useI18n } from "../../hooks/useI18n";

function formatDateInput(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function CapacityLoadBoard() {
  const api = useApi();
  const { t } = useI18n();
  const today = new Date();
  const defaultEnd = new Date(today);
  defaultEnd.setDate(defaultEnd.getDate() + 13);

  const [startDate, setStartDate] = useState(formatDateInput(today));
  const [endDate, setEndDate] = useState(formatDateInput(defaultEnd));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get(
        `/api/v1/scheduling/capacity/load-balance?start_date=${startDate}&end_date=${endDate}`,
      );
      setReport(data);
    } catch (err) {
      setError(err?.message || t("production.capacity.loadFailed"));
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [api, startDate, endDate, t]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4" data-zh-skip>
      <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl p-4 shadow-[var(--shadow-pop)] flex flex-col sm:flex-row gap-3 sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink)]">
            {t("production.capacity.title")}
          </h2>
          <p className="text-sm text-[var(--ink-3)] mt-1">
            {t("production.capacity.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-[var(--ink-3)]">
            {t("production.capacity.start")}
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 block bg-[var(--paper-sunk)] border border-[var(--rule-hair)] rounded px-2 py-1 text-[var(--ink)]"
            />
          </label>
          <label className="text-xs text-[var(--ink-3)]">
            {t("production.capacity.end")}
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 block bg-[var(--paper-sunk)] border border-[var(--rule-hair)] rounded px-2 py-1 text-[var(--ink)]"
            />
          </label>
          <button
            type="button"
            onClick={load}
            className="px-3 py-2 bg-[var(--ink)] text-[var(--paper)] rounded-lg text-sm"
          >
            {t("production.capacity.refresh")}
          </button>
        </div>
      </div>

      {loading && (
        <div className="text-center py-10 text-[var(--ink-3)]">
          {t("production.capacity.loading")}
        </div>
      )}
      {error && (
        <div className="bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg p-3 text-sm">
          {error}
        </div>
      )}

      {!loading && report && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-lg p-3">
              <div className="text-xs text-[var(--ink-3)]">
                {t("production.capacity.stat.window")}
              </div>
              <div className="text-xl font-semibold text-[var(--ink)] mt-1">
                {report.window_days}{" "}
                <span className="text-sm font-normal text-[var(--ink-3)]">
                  {t("production.capacity.days")}
                </span>
              </div>
            </div>
            <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-lg p-3">
              <div className="text-xs text-[var(--ink-3)]">
                {t("production.capacity.stat.overloaded")}
              </div>
              <div
                className={`text-xl font-semibold mt-1 ${
                  report.overloaded_count > 0 ? "text-red-400" : "text-[var(--ink)]"
                }`}
              >
                {report.overloaded_count}
              </div>
            </div>
            <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-lg p-3">
              <div className="text-xs text-[var(--ink-3)]">
                {t("production.capacity.stat.overloadHours")}
              </div>
              <div className="text-xl font-semibold text-[var(--ink)] mt-1">
                {Number(report.total_overload_hours || 0).toFixed(1)}
              </div>
            </div>
          </div>

          <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--rule-hair)] text-left text-[var(--ink-3)]">
                    <th className="px-4 py-3 font-medium">
                      {t("production.capacity.col.workCenter")}
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      {t("production.capacity.col.available")}
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      {t("production.capacity.col.scheduled")}
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      {t("production.capacity.col.unscheduled")}
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      {t("production.capacity.col.load")}
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      {t("production.capacity.col.util")}
                    </th>
                    <th className="px-4 py-3 font-medium text-right">
                      {t("production.capacity.col.overload")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(report.work_centers || []).map((row) => (
                    <tr
                      key={row.work_center_id}
                      className="border-b border-[var(--rule-hair)] last:border-0"
                    >
                      <td className="px-4 py-3 text-[var(--ink)]">
                        <div className="font-medium">
                          {row.code}
                          {row.is_bottleneck && (
                            <span className="ml-2 text-xs text-amber-400">
                              {t("production.capacity.bottleneck")}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--ink-3)]">{row.name}</div>
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--ink-2)]">
                        {row.available_hours}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--ink-2)]">
                        {row.scheduled_hours}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--ink-2)]">
                        {row.unscheduled_hours}
                      </td>
                      <td className="px-4 py-3 text-right text-[var(--ink)] font-medium">
                        {row.total_load_hours}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span
                          className={
                            row.utilization_percent > 100
                              ? "text-red-400 font-medium"
                              : row.utilization_percent >= 85
                                ? "text-amber-400"
                                : "text-[var(--ink-2)]"
                          }
                        >
                          {row.utilization_percent}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-red-400">
                        {row.overload_hours > 0 ? row.overload_hours : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {report.suggestions?.length > 0 && (
            <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl p-4">
              <h3 className="text-sm font-semibold text-[var(--ink)] mb-2">
                {t("production.capacity.suggestions")}
              </h3>
              <ul className="space-y-2 text-sm text-[var(--ink-2)]">
                {report.suggestions.map((s, idx) => (
                  <li key={`${s.from_work_center_id}-${s.to_work_center_id}-${idx}`}>
                    <span className="text-amber-400 font-mono">
                      {s.from_work_center_code}
                    </span>
                    {" → "}
                    <span className="text-green-400 font-mono">
                      {s.to_work_center_code}
                    </span>
                    {": "}
                    {t("production.capacity.suggestMove", {
                      hours: s.hours,
                      from: s.from_work_center_code,
                      to: s.to_work_center_code,
                    })}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
