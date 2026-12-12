import { useI18n } from "../../../hooks/useI18n";

export function BambuddyHeader({ openUrl, onRefresh }) {
  const { t } = useI18n();
  return (
    <div
      className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between"
      data-zh-skip
    >
      <div>
        <h1 className="text-2xl font-bold text-white">{t("bambuddy.header.title")}</h1>
        <p className="text-gray-400 mt-1">{t("bambuddy.header.subtitle")}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => window.open(openUrl, "_blank", "noopener,noreferrer")}
          className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-md text-sm font-medium"
        >
          {t("bambuddy.header.open")}
        </button>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-md text-sm font-medium"
        >
          {t("bambuddy.header.refresh")}
        </button>
      </div>
    </div>
  );
}
