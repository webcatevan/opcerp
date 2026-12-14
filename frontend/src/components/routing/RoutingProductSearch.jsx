/**
 * RoutingProductSearch — typeahead product picker for creating a routing.
 * Debounced server search by SKU/name; dropdown is portaled to document.body
 * so modal overflow does not clip the list.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { API_URL } from "../../config/api";
import { useI18n } from "../../hooks/useI18n";

const SEARCH_DEBOUNCE_MS = 250;
const SEARCH_LIMIT = 30;

function formatProduct(p) {
  return `${p.sku || "—"} - ${p.name || ""}`;
}

export default function RoutingProductSearch({
  products = [],
  value,
  onChange,
  placeholder,
}) {
  const { t } = useI18n();
  const searchPlaceholder =
    placeholder || t("manufacturing.routing.productSearch.placeholder");
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState({ term: "", items: [], error: null });
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const inputRef = useRef(null);
  const requestIdRef = useRef(0);

  const term = query.trim();
  const selected =
    products.find((p) => String(p.id) === String(value)) ||
    search.items.find((p) => String(p.id) === String(value));

  const updateMenuPosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 280 && rect.top > spaceBelow;
    setMenuStyle({
      position: "fixed",
      left: rect.left,
      width: rect.width,
      zIndex: 10000,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 4, maxHeight: Math.min(288, rect.top - 8) }
        : { top: rect.bottom + 4, maxHeight: Math.min(288, spaceBelow - 8) }),
    });
  };

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    updateMenuPosition();
    const onReposition = () => updateMenuPosition();
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleClickOutside = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    if (!term) {
      setSearch({ term: "", items: [], error: null });
      return undefined;
    }

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_URL}/api/v1/products?search=${encodeURIComponent(term)}&limit=${SEARCH_LIMIT}`,
          { credentials: "include" }
        );
        if (requestId !== requestIdRef.current) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const items = Array.isArray(data?.items)
          ? data.items
          : Array.isArray(data)
            ? data
            : [];
        setSearch({ term, items, error: null });
        setHighlightedIndex(0);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        setSearch({
          term,
          items: [],
          error:
            err?.message || t("manufacturing.routing.productSearch.failed"),
        });
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [term, t]);

  const searching = Boolean(term) && search.term !== term;
  const results = term ? search.items : products.slice(0, SEARCH_LIMIT);

  const pick = (product) => {
    onChange?.(String(product.id));
    setIsOpen(false);
    setQuery("");
  };

  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[highlightedIndex]) pick(results[highlightedIndex]);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const menu = isOpen && menuStyle
    ? createPortal(
        <div
          ref={menuRef}
          style={menuStyle}
          className="bg-gray-800 border border-gray-700 rounded-lg shadow-xl overflow-hidden"
        >
          <div className="p-2 border-b border-gray-700">
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder={searchPlaceholder}
              className="w-full bg-gray-900 border border-gray-600 rounded px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500"
              autoFocus
            />
          </div>
          <div className="overflow-y-auto" style={{ maxHeight: "calc(100% - 52px)" }} aria-live="polite">
            {searching && (
              <div className="px-3 py-2 text-gray-500 text-sm">
                {t("manufacturing.routing.productSearch.searching")}
              </div>
            )}
            {!searching && search.error && term && (
              <div className="px-3 py-2 text-red-400 text-sm">{search.error}</div>
            )}
            {!searching && results.length === 0 && (
              <div className="px-3 py-2 text-gray-500 text-sm">
                {term
                  ? t("manufacturing.routing.productSearch.noMatch")
                  : t("manufacturing.routing.productSearch.typeToSearch")}
              </div>
            )}
            {!searching &&
              results.map((p, index) => (
                <div
                  key={p.id}
                  onClick={() => pick(p)}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  className={`px-3 py-2 cursor-pointer text-sm ${
                    index === highlightedIndex || String(p.id) === String(value)
                      ? "bg-blue-600/30 text-blue-300"
                      : "text-white hover:bg-gray-700"
                  }`}
                >
                  {formatProduct(p)}
                </div>
              ))}
          </div>
        </div>,
        document.body
      )
    : null;

  return (
    <div className="relative">
      <div
        ref={triggerRef}
        onClick={() => {
          setIsOpen(true);
          setTimeout(() => inputRef.current?.focus(), 0);
        }}
        className="w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-white cursor-pointer flex items-center justify-between"
      >
        <span className={selected ? "text-white" : "text-gray-500"}>
          {selected
            ? formatProduct(selected)
            : t("manufacturing.routing.productSearch.select")}
        </span>
        <svg
          className="w-4 h-4 text-gray-400 shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </div>
      {menu}
    </div>
  );
}
