/**
 * CapacityRequirementsSection - Routing capacity requirements table.
 *
 * Extracted from OrderDetail.jsx (ARCHITECT-002)
 */
import { useI18n } from "../../hooks/useI18n";

export default function CapacityRequirementsSection({
  capacityRequirements,
  expandedSections,
  onToggle,
  orderQuantity,
}) {
  const { t } = useI18n();
  const totalCapacityHours = capacityRequirements.reduce(
    (sum, op) => sum + (op.total_time_minutes || 0) / 60,
    0
  );

  if (capacityRequirements.length === 0) return null;

  return (
    <div className="bg-[var(--paper)] border border-[var(--rule-hair)] rounded-xl p-6 shadow-[var(--shadow-pop)]" data-zh-skip>
      <button
        onClick={() => onToggle("capacityRequirements")}
        className="flex items-center gap-2 text-lg font-semibold text-[var(--ink)] hover:text-[var(--ink-2)] mb-4"
      >
        <svg
          className={`w-5 h-5 transition-transform ${expandedSections.capacityRequirements ? "rotate-90" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        {t("orderDetail.capacity.title")}
      </button>
      {expandedSections.capacityRequirements && (
        <table className="w-full">
          <thead>
            <tr className="border-b border-[var(--rule-hair)]">
              <th className="text-left p-2 text-[var(--ink-3)]">{t("orderDetail.capacity.col.op")}</th>
              <th className="text-left p-2 text-[var(--ink-3)]">{t("orderDetail.capacity.col.workCenter")}</th>
              <th className="text-right p-2 text-[var(--ink-3)]">{t("orderDetail.capacity.col.setup")}</th>
              <th className="text-right p-2 text-[var(--ink-3)]">{t("orderDetail.capacity.col.run")}</th>
              <th className="text-right p-2 text-[var(--ink-3)]">{t("orderDetail.capacity.col.totalHrs")}</th>
            </tr>
          </thead>
          <tbody>
            {capacityRequirements.map((op, idx) => (
              <tr key={idx} className="border-b border-[var(--rule-hair)]">
                <td className="p-2 text-[var(--ink)]">
                  {op.operation_name || op.operation_code || `OP${idx + 1}`}
                </td>
                <td className="p-2 text-[var(--ink-2)]">{op.work_center_name}</td>
                <td className="p-2 text-right text-[var(--ink-2)]">
                  {op.setup_time_minutes?.toFixed(1) || "0.0"}
                </td>
                <td className="p-2 text-right text-[var(--ink-2)]">
                  {((op.run_time_minutes || 0) * orderQuantity).toFixed(1)}
                </td>
                <td className="p-2 text-right text-[var(--ink)]">
                  {(op.total_time_minutes / 60).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[var(--paper-sunk)] font-semibold">
              <td colSpan="4" className="p-2 text-right text-[var(--ink)]">
                {t("orderDetail.capacity.totalTime")}
              </td>
              <td className="p-2 text-right text-[var(--ink)]">
                {t("orderDetail.capacity.hrs", { hours: totalCapacityHours.toFixed(2) })}
              </td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}
