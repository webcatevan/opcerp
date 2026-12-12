import StatCard from "../StatCard";
import { ACTIVE_FILTER_OPTIONS } from "../../hooks/useItemsActiveFilter";
import { useI18n } from "../../hooks/useI18n";

// Item type options used in the filter dropdown
const ITEM_TYPES = [
  { value: "finished_good", labelKey: "items.type.finished_good", color: "blue" },
  { value: "component", labelKey: "items.type.component", color: "purple" },
  { value: "material", labelKey: "items.type.material", color: "orange" },
  { value: "filament", labelKey: "items.type.filamentLegacy", color: "orange" },
  { value: "packaging", labelKey: "items.type.packaging", color: "teal" },
  { value: "supply", labelKey: "items.type.supply", color: "yellow" },
  { value: "service", labelKey: "items.type.service", color: "green" },
];

/**
 * Filter controls and stat cards for the Items page.
 * Contains search input, type dropdown, active-only toggle, and clickable stat cards.
 */
export default function ItemsFilterBar({
  filters,
  onFiltersChange,
  activeFilter,
  onActiveFilterChange,
  quickFilter,
  onQuickFilterChange,
  stats,
}) {
  const { t } = useI18n();

  function handleStatClick(filterKey) {
    if (filterKey === "all") {
      onQuickFilterChange(quickFilter === "all" ? null : "all");
      onFiltersChange({ ...filters, itemType: "all" });
      return;
    }

    if (filterKey === "needs_reorder") {
      onQuickFilterChange(quickFilter === "needs_reorder" ? null : "needs_reorder");
      return;
    }

    const isActive = quickFilter === filterKey;
    onQuickFilterChange(isActive ? null : filterKey);
    onFiltersChange({ ...filters, itemType: isActive ? "all" : filterKey });
  }

  return (
    <div className="space-y-6" data-zh-skip>
      {/* Filters */}
      <div className="flex gap-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
        <div className="flex-1">
          <input
            type="text"
            placeholder={t("items.filter.searchPlaceholder")}
            value={filters.search}
            onChange={(e) =>
              onFiltersChange({ ...filters, search: e.target.value })
            }
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white placeholder-gray-500"
          />
        </div>
        <select
          value={filters.itemType}
          onChange={(e) => {
            onFiltersChange({ ...filters, itemType: e.target.value });
            onQuickFilterChange(null);
          }}
          className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
        >
          <option value="all">{t("items.filter.allTypes")}</option>
          {ITEM_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {t(type.labelKey)}
            </option>
          ))}
        </select>
        <select
          value={activeFilter}
          onChange={(e) => onActiveFilterChange(e.target.value)}
          aria-label={t("items.filter.statusAria")}
          className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white"
        >
          {ACTIVE_FILTER_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {t(o.labelKey)}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-gray-400">
          <input
            type="checkbox"
            checked={filters.includeVariants}
            onChange={(e) =>
              onFiltersChange({ ...filters, includeVariants: e.target.checked })
            }
            className="rounded"
          />
          {t("items.filter.showVariants")}
        </label>
      </div>

      {/* Stats - Clickable filters */}
      <div className="grid grid-cols-6 gap-4">
        <StatCard
          variant="simple"
          title={t("items.stats.total")}
          value={stats.total}
          color="neutral"
          onClick={() => handleStatClick("all")}
          active={quickFilter === "all"}
        />
        <StatCard
          variant="simple"
          title={t("items.stats.finishedGoods")}
          value={stats.finishedGoods}
          color="primary"
          onClick={() => handleStatClick("finished_good")}
          active={quickFilter === "finished_good"}
        />
        <StatCard
          variant="simple"
          title={t("items.stats.components")}
          value={stats.components}
          color="secondary"
          onClick={() => handleStatClick("component")}
          active={quickFilter === "component"}
        />
        <StatCard
          variant="simple"
          title={t("items.stats.materials")}
          value={stats.materials}
          color="primary"
          onClick={() => handleStatClick("material")}
          active={quickFilter === "material"}
        />
        <StatCard
          variant="simple"
          title={t("items.stats.supplies")}
          value={stats.supplies}
          color="warning"
          onClick={() => handleStatClick("supply")}
          active={quickFilter === "supply"}
        />
        <StatCard
          variant="simple"
          title={t("items.stats.needsReorder")}
          value={stats.needsReorder}
          color="danger"
          onClick={() => handleStatClick("needs_reorder")}
          active={quickFilter === "needs_reorder"}
        />
      </div>
    </div>
  );
}
