/**
 * One card per sliced plate of a vendor file.
 */
import { useI18n } from "../../../hooks/useI18n";
import { formatGrams, formatMinutes, partLabel } from "./plateCompositionPlan";

function pieceNumbers(group, t) {
  const grams = group.piece_grams > 0 ? formatGrams(group.piece_grams) : "";
  const minutes = group.piece_minutes > 0 ? formatMinutes(group.piece_minutes) : "";
  if (grams && minutes) return t("intake.manifest.eachBoth", { grams, minutes });
  if (grams) return t("intake.manifest.eachGrams", { grams });
  return minutes ? t("intake.manifest.eachMinutes", { minutes }) : "";
}

function PlateCard({ plate }) {
  const { t } = useI18n();
  const title = t("intake.manifest.plate", { index: plate.plate_index });
  const sourceNote = (source) => {
    if (source === "volume") return t("intake.manifest.sourceVolume");
    if (source === "even") return t("intake.manifest.sourceEven");
    return null;
  };
  const facts = [
    formatMinutes(plate.plate_time_minutes),
    formatGrams(plate.total_grams),
    plate.object_count != null &&
      t("intake.manifest.objects", { count: plate.object_count }),
  ].filter(Boolean);
  return (
    <section
      aria-label={title}
      className="bg-gray-800/50 border border-gray-700 rounded-lg p-4 space-y-3"
      data-zh-skip
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-white font-medium">
          {title}
          {plate.name && plate.name !== title && (
            <span className="text-gray-400 font-normal"> — {plate.name}</span>
          )}
        </h3>
        <span className="text-sm text-gray-400">{facts.join(" · ")}</span>
      </div>

      {(plate.slots?.length > 0 || plate.outside_grams > 0) && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-400">
          {(plate.slots || []).map((slot) => (
            <span key={slot.slot} className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-3 rounded border border-gray-600"
                style={{ backgroundColor: slot.color_hex || "#888" }}
              />
              {[
                slot.material || t("intake.manifest.slot", { n: slot.slot + 1 }),
                formatGrams(slot.grams),
              ].join(" · ")}
            </span>
          ))}
          {plate.outside_grams > 0 && (
            <span>
              {t("intake.manifest.purge", {
                grams: formatGrams(plate.outside_grams),
              })}
            </span>
          )}
        </div>
      )}

      <ul className="space-y-1">
        {plate.groups.map((group) => (
          <li
            key={group.key}
            className="flex flex-wrap items-baseline gap-x-3 bg-gray-800 rounded px-3 py-1.5 text-sm"
          >
            <span className="text-white">{`${partLabel(group)} × ${group.count}`}</span>
            <span className="text-gray-400">{pieceNumbers(group, t)}</span>
            {sourceNote(group.source) && (
              <span className="text-yellow-400/80 text-xs">{sourceNote(group.source)}</span>
            )}
          </li>
        ))}
      </ul>

      {(plate.warnings || []).map((warning) => (
        <p key={warning} className="text-yellow-400 text-xs">
          {warning}
        </p>
      ))}
    </section>
  );
}

export default function PlateManifestCards({ plates }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {plates.map((plate) => (
        <PlateCard key={plate.plate_index} plate={plate} />
      ))}
    </div>
  );
}
