import { useI18n } from "../../../hooks/useI18n";

export function BambuddyLegalNotice() {
  const { t } = useI18n();
  return (
    <section className="bg-gray-900/40 border border-gray-700/70 rounded-lg p-5" data-zh-skip>
      <h2 className="text-sm font-semibold text-gray-200">
        {t("bambuddy.legal.title")}
      </h2>
      <p className="text-sm text-gray-400 mt-2">{t("bambuddy.legal.body")}</p>
      <a
        href="https://github.com/maziggy/bambuddy"
        target="_blank"
        rel="noreferrer"
        className="inline-flex mt-3 text-sm text-blue-400 hover:text-blue-300"
      >
        {t("bambuddy.legal.source")}
      </a>
    </section>
  );
}
