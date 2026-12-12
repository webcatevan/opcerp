/**
 * AdjustmentReasonModal - Modal for selecting inventory adjustment reason and notes.
 */
import Modal from "../Modal";
import { useI18n } from "../../hooks/useI18n";

const ADJUSTMENT_REASONS = [
  { value: "Physical count", labelKey: "items.adjust.reason.physicalCount" },
  { value: "Found inventory", labelKey: "items.adjust.reason.found" },
  { value: "Damaged goods", labelKey: "items.adjust.reason.damaged" },
  { value: "Theft/Loss", labelKey: "items.adjust.reason.theft" },
  { value: "Expired material", labelKey: "items.adjust.reason.expired" },
  { value: "Quality issue", labelKey: "items.adjust.reason.quality" },
  { value: "Returned goods", labelKey: "items.adjust.reason.returned" },
  { value: "Vendor error", labelKey: "items.adjust.reason.vendorError" },
  { value: "System correction", labelKey: "items.adjust.reason.system" },
  { value: "Other", labelKey: "items.adjust.reason.other" },
];

export default function AdjustmentReasonModal({
  isOpen,
  adjustmentReason,
  adjustmentNotes,
  adjustingQty,
  onReasonChange,
  onNotesChange,
  onConfirm,
  onClose,
}) {
  const { t } = useI18n();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("items.adjust.title")}
      className="w-full max-w-md"
      disableClose={adjustingQty}
    >
      <div className="p-6" data-zh-skip>
        <div className="mb-4">
          <label className="block text-sm text-gray-400 mb-2">
            {t("items.adjust.reasonLabel")}
          </label>
          <select
            value={adjustmentReason}
            onChange={(e) => onReasonChange(e.target.value)}
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
            autoFocus
          >
            <option value="">{t("items.adjust.selectReason")}</option>
            {ADJUSTMENT_REASONS.map((reason) => (
              <option key={reason.value} value={reason.value}>
                {t(reason.labelKey)}
              </option>
            ))}
          </select>
        </div>

        {adjustmentReason === "Other" && (
          <div className="mb-4">
            <label className="block text-sm text-gray-400 mb-2">
              {t("items.adjust.specifyLabel")}
            </label>
            <input
              type="text"
              value={adjustmentNotes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder={t("items.adjust.specifyPlaceholder")}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
            />
          </div>
        )}

        {adjustmentReason && adjustmentReason !== "Other" && (
          <div className="mb-4">
            <label className="block text-sm text-gray-400 mb-2">
              {t("items.adjust.notesLabel")}
            </label>
            <textarea
              value={adjustmentNotes}
              onChange={(e) => onNotesChange(e.target.value)}
              placeholder={t("items.adjust.notesPlaceholder")}
              rows={2}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white resize-none"
            />
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
          >
            {t("items.adjust.cancel")}
          </button>
          <button
            onClick={onConfirm}
            disabled={!adjustmentReason.trim() || (adjustmentReason === "Other" && !adjustmentNotes.trim())}
            className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {t("items.adjust.confirm")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
