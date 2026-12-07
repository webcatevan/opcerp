/**
 * CategoryNode - Recursive tree node for category sidebar (filter only).
 */
export default function CategoryNode({
  node,
  expandedCategories,
  selectedCategory,
  toggleExpand,
  setSelectedCategory,
  depth = 0,
}) {
  const hasChildren = node.children && node.children.length > 0;
  const isExpanded = expandedCategories.has(node.id);
  const isSelected = selectedCategory === node.id;

  return (
    <div>
      <div
        className={`flex items-center ${
          isSelected
            ? "bg-blue-600/20 text-blue-400 border border-blue-500/30"
            : "text-gray-400 hover:bg-gray-800 hover:text-white"
        } rounded-lg transition-colors`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={() => toggleExpand(node.id)}
            className="p-1 hover:text-white flex-shrink-0"
          >
            <svg
              className={`w-3 h-3 transition-transform ${
                isExpanded ? "rotate-90" : ""
              }`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        ) : (
          <span className="w-5 flex-shrink-0" />
        )}

        <button
          type="button"
          onClick={() => setSelectedCategory(node.id)}
          className="flex-1 text-left py-2 pr-2 text-sm truncate"
          title={node.name}
        >
          <span className={`${!node.is_active ? "line-through opacity-50" : ""}`}>
            {node.name}
          </span>
          {node.item_count > 0 && (
            <span className="text-xs text-gray-600 ml-1">
              ({node.item_count})
            </span>
          )}
        </button>
      </div>

      {hasChildren && isExpanded && (
        <div>
          {node.children.map((child) => (
            <CategoryNode
              key={child.id}
              node={child}
              expandedCategories={expandedCategories}
              selectedCategory={selectedCategory}
              toggleExpand={toggleExpand}
              setSelectedCategory={setSelectedCategory}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
