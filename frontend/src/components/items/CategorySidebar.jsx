import { Link } from "react-router-dom";
import CategoryNode from "./CategoryNode";
import { useI18n } from "../../hooks/useI18n";

/**
 * Left sidebar showing the category tree for filtering items.
 * Category create/edit/delete lives under System Parameters.
 */
export default function CategorySidebar({
  categoryTree,
  expandedCategories,
  selectedCategory,
  onToggleExpand,
  onSelectCategory,
}) {
  const { t } = useI18n();

  return (
    <div className="w-64 flex-shrink-0" data-zh-skip>
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <div className="flex justify-between items-center mb-4 gap-2">
          <h2 className="text-lg font-semibold text-white">{t("items.category.title")}</h2>
          <Link
            to="/admin/system-parameters?tab=categories"
            className="text-blue-400 hover:text-blue-300 text-sm whitespace-nowrap"
          >
            {t("items.category.manage")}
          </Link>
        </div>

        <button
          type="button"
          onClick={() => onSelectCategory(null)}
          className={`w-full text-left px-3 py-2 rounded-lg text-sm mb-2 transition-colors ${
            selectedCategory === null
              ? "bg-blue-600/20 text-blue-400 border border-blue-500/30"
              : "text-gray-400 hover:bg-gray-800 hover:text-white"
          }`}
        >
          {t("items.category.allItems")}
        </button>

        <div className="space-y-1">
          {categoryTree.map((node) => (
            <CategoryNode
              key={node.id}
              node={node}
              expandedCategories={expandedCategories}
              selectedCategory={selectedCategory}
              toggleExpand={onToggleExpand}
              setSelectedCategory={onSelectCategory}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
