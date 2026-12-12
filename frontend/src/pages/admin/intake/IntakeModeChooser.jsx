/**
 * Intake-mode choice for a multi-plate file.
 */
import { useI18n } from "../../../hooks/useI18n";

export default function IntakeModeChooser({
  mode,
  onModeChange,
  plateCount,
  isRaw = true,
  showPlateLayouts = false,
}) {
  const { t } = useI18n();
  const optionClass = (selected) =>
    `text-left rounded-lg border px-4 py-3 transition-colors ${
      selected
        ? "border-blue-500 bg-blue-500/10"
        : "border-gray-700 bg-gray-800 hover:border-gray-600"
    }`;
  const optionCount = 1 + (isRaw ? 1 : 0) + (showPlateLayouts ? 1 : 0);

  return (
    <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4" data-zh-skip>
      <h2 className="text-base font-semibold text-white mb-3">
        {t("intake.mode.title")}
      </h2>
      <div
        className={`grid grid-cols-1 gap-2 ${
          optionCount > 2 ? "md:grid-cols-3" : "md:grid-cols-2"
        }`}
      >
        <button
          type="button"
          onClick={() => onModeChange("plate")}
          aria-pressed={mode === "plate"}
          className={optionClass(mode === "plate")}
        >
          <span className="block text-white font-medium">
            {t("intake.mode.onePlate")}
          </span>
          <span className="block text-gray-500 text-sm mt-1">
            {t("intake.mode.onePlateHint")}
          </span>
        </button>
        {isRaw && (
          <button
            type="button"
            onClick={() => onModeChange("assembly")}
            aria-pressed={mode === "assembly"}
            className={optionClass(mode === "assembly")}
          >
            <span className="block text-white font-medium">
              {t("intake.mode.assembly", { count: plateCount })}
            </span>
            <span className="block text-gray-500 text-sm mt-1">
              {t("intake.mode.assemblyHint")}
            </span>
          </button>
        )}
        {showPlateLayouts && (
          <button
            type="button"
            onClick={() => onModeChange("plateLayouts")}
            aria-pressed={mode === "plateLayouts"}
            disabled={isRaw}
            className={`${optionClass(mode === "plateLayouts")} ${
              isRaw ? "opacity-50 cursor-not-allowed" : ""
            }`}
          >
            <span className="block text-white font-medium">
              {t("intake.mode.plateLayouts")}
            </span>
            <span className="block text-gray-500 text-sm mt-1">
              {isRaw
                ? t("intake.mode.plateLayoutsNeedsSliced")
                : t("intake.mode.plateLayoutsHint")}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
