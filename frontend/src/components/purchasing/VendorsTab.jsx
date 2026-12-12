import EmptyState from "../EmptyState";
import { useI18n } from "../../hooks/useI18n";

export default function VendorsTab({
  filteredVendors,
  hasActiveFilters,
  onClearFilters,
  onCreateVendor,
  onViewVendor,
  onEditVendor,
  onDeleteVendor,
}) {
  const { t } = useI18n();
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden" data-zh-skip>
      <table className="w-full">
        <thead className="bg-gray-800/50">
          <tr>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.code")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.name")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.contact")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.email")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.phone")}
            </th>
            <th className="text-left py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.location")}
            </th>
            <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.pos")}
            </th>
            <th className="text-center py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.active")}
            </th>
            <th className="text-right py-3 px-4 text-xs font-medium text-gray-400 uppercase">
              {t("purchasing.vendors.col.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {filteredVendors.map((vendor) => (
            <tr
              key={vendor.id}
              className="border-b border-gray-800 hover:bg-gray-800/50 cursor-pointer"
              onClick={() => onViewVendor(vendor)}
            >
              <td className="py-3 px-4 text-white font-medium">
                {vendor.code}
              </td>
              <td className="py-3 px-4 text-blue-400 hover:text-blue-300">
                {vendor.name}
              </td>
              <td className="py-3 px-4 text-gray-400">
                {vendor.contact_name || "-"}
              </td>
              <td className="py-3 px-4 text-gray-400">
                {vendor.email || "-"}
              </td>
              <td className="py-3 px-4 text-gray-400">
                {vendor.phone || "-"}
              </td>
              <td className="py-3 px-4 text-gray-400">
                {vendor.city && vendor.state
                  ? `${vendor.city}, ${vendor.state}`
                  : "-"}
              </td>
              <td className="py-3 px-4 text-center text-gray-400">
                {vendor.po_count}
              </td>
              <td className="py-3 px-4 text-center">
                <span
                  className={`px-2 py-1 rounded-full text-xs ${
                    vendor.is_active
                      ? "bg-green-500/20 text-green-400"
                      : "bg-red-500/20 text-red-400"
                  }`}
                >
                  {vendor.is_active ? t("purchasing.vendors.yes") : t("purchasing.vendors.no")}
                </span>
              </td>
              <td className="py-3 px-4 text-right space-x-2" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => onViewVendor(vendor)}
                  className="text-gray-400 hover:text-white text-sm"
                >
                  {t("purchasing.vendors.action.view")}
                </button>
                <button
                  onClick={() => onEditVendor(vendor)}
                  className="text-blue-400 hover:text-blue-300 text-sm"
                >
                  {t("purchasing.vendors.action.edit")}
                </button>
                <button
                  onClick={() => onDeleteVendor(vendor.id)}
                  className="text-red-400 hover:text-red-300 text-sm"
                >
                  {t("purchasing.vendors.action.delete")}
                </button>
              </td>
            </tr>
          ))}
          {filteredVendors.length === 0 && (
            <tr>
              <td colSpan={9} className="py-4">
                {hasActiveFilters ? (
                  <EmptyState
                    icon="filter"
                    title={t("purchasing.vendors.empty.filtered")}
                    onClearFilters={onClearFilters}
                  />
                ) : (
                  <EmptyState
                    icon="customers"
                    title={t("purchasing.vendors.empty.title")}
                    description={t("purchasing.vendors.empty.description")}
                    actionLabel={t("purchasing.vendors.empty.action")}
                    onAction={onCreateVendor}
                  />
                )}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
