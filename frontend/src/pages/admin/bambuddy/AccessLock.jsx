import { Link } from "react-router-dom";
import { useI18n } from "../../../hooks/useI18n";

export function BambuddyAccessLock({ isPro }) {
  const { t } = useI18n();
  return (
    <div className="space-y-4" data-zh-skip>
      <h1 className="text-2xl font-bold text-white">{t("bambuddy.header.title")}</h1>
      <div className="bg-gray-800/40 border border-gray-700 rounded-lg p-6">
        <h2 className="text-lg font-semibold text-white">
          {isPro ? t("bambuddy.lock.notEnabled") : t("bambuddy.lock.proRequired")}
        </h2>
        <p className="text-sm text-gray-400 mt-2">
          {isPro
            ? t("bambuddy.lock.notEnabledBody")
            : t("bambuddy.lock.proRequiredBody")}
        </p>
        <Link
          to="/admin/license"
          className="inline-flex mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-sm font-medium"
        >
          {t("bambuddy.lock.openLicense")}
        </Link>
      </div>
    </div>
  );
}
