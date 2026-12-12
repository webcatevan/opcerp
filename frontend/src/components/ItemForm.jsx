/**
 * ItemForm - Simple single-screen form for creating/editing items
 *
 * Replaces the complex ItemWizard with a clean, focused form.
 * BOM and Routing are managed separately via dedicated editors.
 */
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { API_URL } from "../config/api";
import {
  validateRequired,
  validatePrice,
  validateNumber,
  validateSKU,
  validateForm,
  hasErrors,
} from "../utils/validation";
import { FormErrorSummary, RequiredIndicator } from "./ErrorMessage";
import { ITEM_TYPES } from "./item-wizard/constants";
import Modal from "./Modal";
import ItemActiveControls from "./items/ItemActiveControls";
import ItemFormLoadState from "./items/ItemFormLoadState";
import ProductSourcesSection from "./items/ProductSourcesSection";
import useItemEditSource from "../hooks/useItemEditSource";
import { useLocale } from "../contexts/LocaleContext";
import { useI18n } from "../hooks/useI18n";
import { normalizeWeightUnit } from "../lib/weightUnit";

const PROCUREMENT_TYPES = [
  { value: "make", labelKey: "items.form.procurement.make" },
  { value: "buy", labelKey: "items.form.procurement.buy" },
  { value: "make_or_buy", labelKey: "items.form.procurement.makeOrBuy" },
];

const STOCKING_POLICIES = [
  { value: "on_demand", labelKey: "items.form.stocking.onDemand" },
  { value: "stocked", labelKey: "items.form.stocking.stocked" },
];

const DIMENSION_FIELDS = [
  { name: "length_in", labelKey: "items.form.lengthIn" },
  { name: "width_in", labelKey: "items.form.widthIn" },
  { name: "height_in", labelKey: "items.form.heightIn" },
];

const UOM_FALLBACK = [
  { value: "EA", labelKey: "items.form.uom.ea" },
  { value: "KG", labelKey: "items.form.uom.kg" },
  { value: "G", labelKey: "items.form.uom.g" },
  { value: "LB", labelKey: "items.form.uom.lb" },
  { value: "M", labelKey: "items.form.uom.m" },
  { value: "FT", labelKey: "items.form.uom.ft" },
  { value: "HR", labelKey: "items.form.uom.hr" },
];

const optionalNumber = (value) =>
  value === "" || value === null || value === undefined ? null : parseFloat(value);

const buildFormState = (item) => ({
  sku: item?.sku || "",
  name: item?.name || "",
  description: item?.description || "",
  item_type: item?.item_type || "finished_good",
  procurement_type: item?.procurement_type || "make",
  stocking_policy: item?.stocking_policy || "on_demand",
  category_id: item?.category_id || null,
  unit: item?.unit || "EA",
  standard_cost: item?.standard_cost || "",
  selling_price: item?.selling_price || "",
  reorder_point: item?.reorder_point || "",
  safety_stock: item?.safety_stock ?? "",
  lead_time_days: item?.lead_time_days ?? "",
  min_order_qty: item?.min_order_qty ?? "",
  preferred_vendor_id: item?.preferred_vendor_id || null,
  // Stored as-entered; unit label comes from company weight_unit setting.
  weight_oz: item?.weight_oz || "",
  length_in: item?.length_in || "",
  width_in: item?.width_in || "",
  height_in: item?.height_in || "",
  image_url: item?.image_url || "",
});

/** Create an item, or edit one (`editingItem` is an Items list row; the full item is loaded first). */
export default function ItemForm({
  isOpen,
  onClose,
  onSuccess,
  editingItem = null,
}) {
  const { t } = useI18n();
  const { weight_unit: weightUnit = "oz" } = useLocale();
  const physicalFields = useMemo(
    () => [
      {
        name: "weight_oz",
        label:
          normalizeWeightUnit(weightUnit) === "g"
            ? t("items.form.weightG")
            : t("items.form.weightOz"),
      },
      ...DIMENSION_FIELDS.map((f) => ({ name: f.name, label: t(f.labelKey) })),
    ],
    [weightUnit, t],
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [categories, setCategories] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [uomClasses, setUomClasses] = useState([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // When editing, the form starts from the full item (the list row lacks the
  // weight and dimensions), and is not shown until that has loaded.
  const { item: sourceItem, status: sourceStatus, retry: retrySource } = useItemEditSource(isOpen, editingItem);
  const [formData, setFormData] = useState(() => buildFormState(editingItem));

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/items/categories`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setCategories(data);
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("ItemForm: fetchCategories failed", {
          endpoint: `${API_URL}/api/v1/items/categories`,
          message: err?.message,
          stack: err?.stack,
        });
      }
    }
  }, []);

  const fetchUomClasses = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/admin/uom/classes`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setUomClasses(data);
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("ItemForm: fetchUomClasses failed", {
          endpoint: `${API_URL}/api/v1/admin/uom/classes`,
          message: err?.message,
          stack: err?.stack,
        });
      }
      setUomClasses([]);
    }
  }, []);

  const fetchVendors = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/v1/vendors?active_only=true`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setVendors(Array.isArray(data) ? data : data.items || []);
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("ItemForm: fetchVendors failed", err);
      }
      setVendors([]);
    }
  }, []);

  useEffect(() => {
    if (isOpen && sourceStatus === "ready") {
      fetchCategories();
      fetchUomClasses();
      fetchVendors();
      setFormData(buildFormState(sourceItem));
      setError(null);
      setErrors({});
    }
  }, [isOpen, sourceStatus, sourceItem, fetchCategories, fetchUomClasses, fetchVendors]);

  // Auto-configure material type settings
  useEffect(() => {
    if (formData.item_type === 'material' && !editingItem) {
      setFormData(prev => ({
        ...prev,
        unit: 'G',
        procurement_type: 'buy',
      }));
    }
  }, [formData.item_type, editingItem]);

  const validateFormData = () => {
    const isPackaging = formData.item_type === "packaging";
    const validationRules = {
      name: [(v) => validateRequired(v, t("items.form.validation.itemName"))],
      unit: [(v) => validateRequired(v, t("items.form.validation.unit"))],
      item_type: [(v) => validateRequired(v, t("items.form.validation.itemType"))],
      procurement_type: [(v) => validateRequired(v, t("items.form.validation.procurement"))],
    };

    // Only validate SKU if it's provided (it's optional - can be auto-generated)
    if (formData.sku && formData.sku.trim()) {
      validationRules.sku = [(v) => validateSKU(v)];
    }

    // Validate numeric fields if they have values
    if (formData.standard_cost !== "" && formData.standard_cost !== null) {
      validationRules.standard_cost = [
        (v) => validatePrice(v, t("items.form.validation.standardCost")),
      ];
    }

    if (formData.selling_price !== "" && formData.selling_price !== null) {
      validationRules.selling_price = [
        (v) => validatePrice(v, t("items.form.validation.sellingPrice")),
      ];
    }

    for (const field of physicalFields) {
      if (isPackaging || (formData[field.name] !== "" && formData[field.name] !== null)) {
        validationRules[field.name] = [
          ...(isPackaging ? [(v) => validateRequired(v, field.label)] : []),
          (v) => validateNumber(v, field.label, { min: 0 }),
        ];
      }
    }

    return validateForm(formData, validationRules);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setErrors({});

    // Validate form
    const validationErrors = validateFormData();
    if (hasErrors(validationErrors)) {
      setErrors(validationErrors);
      return;
    }

    setLoading(true);

    try {
      const payload = {
        sku: formData.sku,
        name: formData.name,
        description: formData.description || null,
        item_type: formData.item_type,
        procurement_type: formData.procurement_type,
        stocking_policy: formData.stocking_policy,
        unit: formData.unit,
        standard_cost: formData.standard_cost
          ? parseFloat(formData.standard_cost)
          : null,
        selling_price: formData.selling_price
          ? parseFloat(formData.selling_price)
          : null,
        weight_oz: optionalNumber(formData.weight_oz),
        length_in: optionalNumber(formData.length_in),
        width_in: optionalNumber(formData.width_in),
        height_in: optionalNumber(formData.height_in),
        reorder_point: formData.stocking_policy === "stocked" && formData.reorder_point
          ? parseFloat(formData.reorder_point)
          : null,
        safety_stock:
          formData.safety_stock === "" || formData.safety_stock == null
            ? null
            : parseFloat(formData.safety_stock),
        lead_time_days:
          formData.lead_time_days === "" || formData.lead_time_days == null
            ? null
            : parseInt(formData.lead_time_days, 10),
        min_order_qty:
          formData.min_order_qty === "" || formData.min_order_qty == null
            ? null
            : parseFloat(formData.min_order_qty),
        preferred_vendor_id: formData.preferred_vendor_id || null,
        category_id: formData.category_id || null,
        image_url: formData.image_url || null,
      };

      const url = editingItem
        ? `${API_URL}/api/v1/items/${editingItem.id}`
        : `${API_URL}/api/v1/items`;

      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || t("items.form.saveFailed"));
      }

      const data = await res.json();
      onSuccess?.(data);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (editingItem && sourceStatus !== "ready") {
    return <ItemFormLoadState isOpen={isOpen} onClose={onClose} status={sourceStatus} onRetry={retrySource} />;
  }

  const formTitle = editingItem ? t("items.form.editTitle") : t("items.form.createTitle");

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={formTitle}
      className="w-full max-w-2xl max-h-[90vh] overflow-y-auto"
      disableClose={loading}
    >
      <div className="p-6" data-zh-skip>
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-white">
              {formTitle}
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white"
            >
              ✕
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl">
              {error}
            </div>
          )}

          <FormErrorSummary errors={errors} className="mb-4" />

          <ItemActiveControls item={editingItem} disabled={JSON.stringify(formData) !== JSON.stringify(buildFormState(sourceItem))} onChanged={(u) => { onSuccess?.(u); onClose(); }} />
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Basic Info */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="item-sku" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.sku")}{" "}
                  <span className="text-gray-500 text-xs">
                    {t("items.form.skuHint")}
                  </span>
                </label>
                <input
                  id="item-sku"
                  type="text"
                  value={formData.sku}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      sku: e.target.value.toUpperCase(),
                    })
                  }
                  aria-invalid={!!errors.sku}
                  aria-describedby={errors.sku ? "item-sku-error" : undefined}
                  className={`w-full px-4 py-2 bg-gray-800 border rounded-lg text-white placeholder-gray-500 focus:outline-none ${
                    errors.sku
                      ? "border-red-500 focus:border-red-500"
                      : "border-gray-700 focus:border-blue-500"
                  }`}
                  placeholder={t("items.form.skuPlaceholder")}
                />
                {errors.sku && (
                  <p id="item-sku-error" role="alert" className="text-red-400 text-sm mt-1">{errors.sku}</p>
                )}
              </div>

              <div>
                <label htmlFor="item-unit" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.unit")} <RequiredIndicator />
                </label>
                <select
                  id="item-unit"
                  value={formData.unit}
                  onChange={(e) =>
                    setFormData({ ...formData, unit: e.target.value })
                  }
                  aria-invalid={!!errors.unit}
                  aria-describedby={errors.unit ? "item-unit-error" : undefined}
                  className={`w-full px-4 py-2 bg-gray-800 border rounded-lg text-white focus:outline-none ${
                    errors.unit
                      ? "border-red-500 focus:border-red-500"
                      : "border-gray-700 focus:border-blue-500"
                  }`}
                >
                  {uomClasses.length > 0 ? (
                    uomClasses.map((cls) => (
                      <optgroup
                        key={cls.uom_class}
                        label={
                          cls.uom_class.charAt(0).toUpperCase() +
                          cls.uom_class.slice(1)
                        }
                      >
                        {cls.units.map((u) => (
                          <option key={u.code} value={u.code}>
                            {`${u.code} - ${u.name}`}
                          </option>
                        ))}
                      </optgroup>
                    ))
                  ) : (
                    // Fallback if UOM API not available
                    UOM_FALLBACK.map((u) => (
                      <option key={u.value} value={u.value}>
                        {t(u.labelKey)}
                      </option>
                    ))
                  )}
                </select>
                {errors.unit && (
                  <p id="item-unit-error" role="alert" className="text-red-400 text-sm mt-1">{errors.unit}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="item-name" className="block text-sm font-medium text-gray-300 mb-1">
                {t("items.form.name")} <RequiredIndicator />
              </label>
              <input
                id="item-name"
                type="text"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                aria-invalid={!!errors.name}
                aria-describedby={errors.name ? "item-name-error" : undefined}
                className={`w-full px-4 py-2 bg-gray-800 border rounded-lg text-white placeholder-gray-500 focus:outline-none ${
                  errors.name
                    ? "border-red-500 focus:border-red-500"
                    : "border-gray-700 focus:border-blue-500"
                }`}
                placeholder={t("items.form.namePlaceholder")}
              />
              {errors.name && (
                <p id="item-name-error" role="alert" className="text-red-400 text-sm mt-1">{errors.name}</p>
              )}
            </div>

            <div>
              <label htmlFor="item-description" className="block text-sm font-medium text-gray-300 mb-1">
                {t("items.form.description")}
              </label>
              <textarea
                id="item-description"
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
                rows="3"
                placeholder={t("items.form.descriptionPlaceholder")}
              />
            </div>

            {/* Image URL / Upload */}
            <div>
              <label htmlFor="item-image-url" className="block text-sm font-medium text-gray-300 mb-1">
                {t("items.form.image")}
              </label>
              <div className="flex gap-3 items-start">
                <div className="flex-1">
                  <div className="flex gap-2">
                    <input
                      id="item-image-url"
                      type="text"
                      value={formData.image_url}
                      onChange={(e) =>
                        setFormData({ ...formData, image_url: e.target.value })
                      }
                      className="flex-1 px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
                      placeholder={t("items.form.imagePlaceholder")}
                    />
                    <input
                      type="file"
                      ref={fileInputRef}
                      accept="image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;

                        // Validate file size (5MB max)
                        if (file.size > 5 * 1024 * 1024) {
                          setError(t("items.form.imageTooLarge"));
                          return;
                        }

                        setUploading(true);
                        setError(null);

                        try {
                          const uploadData = new FormData();
                          uploadData.append("file", file);

                          const res = await fetch(
                            `${API_URL}/api/v1/admin/uploads/product-image`,
                            {
                              method: "POST",
                              credentials: "include",
                              body: uploadData,
                            }
                          );

                          if (!res.ok) {
                            const err = await res.json();
                            throw new Error(err.detail || t("items.form.uploadFailedShort"));
                          }

                          const data = await res.json();
                          // Always store the relative path — nginx/proxy handles routing
                          setFormData((prev) => ({ ...prev, image_url: data.url }));
                        } catch (err) {
                          setError(t("items.form.uploadFailed"));
                        } finally {
                          setUploading(false);
                          // Reset file input
                          if (fileInputRef.current) {
                            fileInputRef.current.value = "";
                          }
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="px-4 py-2 bg-gray-700 border border-gray-600 rounded-lg text-gray-300 hover:bg-gray-600 disabled:opacity-50 whitespace-nowrap"
                    >
                      {uploading ? t("items.form.uploading") : t("items.form.upload")}
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    {t("items.form.imageHint")}
                  </p>
                </div>
                {formData.image_url && (
                  <div className="flex-shrink-0">
                    <img
                      src={formData.image_url}
                      alt={t("items.form.imagePreviewAlt")}
                      className="h-16 w-16 object-cover rounded border border-gray-600"
                      onError={(e) => {
                        e.target.style.display = "none";
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Classification */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="item-type" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.itemType")} <RequiredIndicator />
                </label>
                <select
                  id="item-type"
                  value={formData.item_type}
                  onChange={(e) =>
                    setFormData({ ...formData, item_type: e.target.value })
                  }
                  aria-invalid={!!errors.item_type}
                  aria-describedby={errors.item_type ? "item-type-error" : undefined}
                  className={`w-full px-4 py-2 bg-gray-800 border rounded-lg text-white focus:outline-none ${
                    errors.item_type
                      ? "border-red-500 focus:border-red-500"
                      : "border-gray-700 focus:border-blue-500"
                  }`}
                >
                  {ITEM_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {t(type.labelKey)}
                    </option>
                  ))}
                </select>
                {formData.item_type === 'material' && (
                  <p className="text-xs text-blue-400 mt-1">
                    {t("items.form.materialHint")}
                  </p>
                )}
                {errors.item_type && (
                  <p id="item-type-error" role="alert" className="text-red-400 text-sm mt-1">
                    {errors.item_type}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="item-procurement-type" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.procurement")} <RequiredIndicator />
                </label>
                <select
                  id="item-procurement-type"
                  value={formData.procurement_type}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      procurement_type: e.target.value,
                    })
                  }
                  aria-invalid={!!errors.procurement_type}
                  aria-describedby={errors.procurement_type ? "item-procurement-type-error" : undefined}
                  className={`w-full px-4 py-2 bg-gray-800 border rounded-lg text-white focus:outline-none ${
                    errors.procurement_type
                      ? "border-red-500 focus:border-red-500"
                      : "border-gray-700 focus:border-blue-500"
                  }`}
                >
                  {PROCUREMENT_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {t(type.labelKey)}
                    </option>
                  ))}
                </select>
                {errors.procurement_type && (
                  <p id="item-procurement-type-error" role="alert" className="text-red-400 text-sm mt-1">
                    {errors.procurement_type}
                  </p>
                )}
              </div>
            </div>

            {/* Stocking Policy */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="item-stocking-policy" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.stocking")}
                </label>
                <select
                  id="item-stocking-policy"
                  value={formData.stocking_policy}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      stocking_policy: e.target.value,
                    })
                  }
                  className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-blue-500 focus:outline-none"
                >
                  {STOCKING_POLICIES.map((policy) => (
                    <option key={policy.value} value={policy.value}>
                      {t(policy.labelKey)}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  {formData.stocking_policy === "stocked"
                    ? t("items.form.stocking.hintStocked")
                    : t("items.form.stocking.hintOnDemand")}
                </p>
              </div>

              {formData.stocking_policy === "stocked" && (
                <div>
                  <label htmlFor="item-reorder-point" className="block text-sm font-medium text-gray-300 mb-1">
                    {t("items.form.reorderPoint")}
                  </label>
                  <input
                    id="item-reorder-point"
                    type="number"
                    step="1"
                    min="0"
                    value={formData.reorder_point}
                    onChange={(e) =>
                      setFormData({ ...formData, reorder_point: e.target.value })
                    }
                    className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none"
                    placeholder={t("items.form.reorderPlaceholder")}
                  />
                </div>
              )}
            </div>

            {/* Purchasing planning */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label htmlFor="item-safety-stock" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.safetyStock")}
                </label>
                <input
                  id="item-safety-stock"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.safety_stock}
                  onChange={(e) =>
                    setFormData({ ...formData, safety_stock: e.target.value })
                  }
                  className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-blue-500 focus:outline-none"
                  placeholder="0"
                />
              </div>
              <div>
                <label htmlFor="item-min-order-qty" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.minOrderQty")}
                </label>
                <input
                  id="item-min-order-qty"
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.min_order_qty}
                  onChange={(e) =>
                    setFormData({ ...formData, min_order_qty: e.target.value })
                  }
                  className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-blue-500 focus:outline-none"
                  placeholder="0"
                />
              </div>
              <div>
                <label htmlFor="item-lead-time" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.leadTimeDays")}
                </label>
                <input
                  id="item-lead-time"
                  type="number"
                  step="1"
                  min="0"
                  value={formData.lead_time_days}
                  onChange={(e) =>
                    setFormData({ ...formData, lead_time_days: e.target.value })
                  }
                  className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-blue-500 focus:outline-none"
                  placeholder="0"
                />
              </div>
              <div>
                <label htmlFor="item-preferred-vendor" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.preferredVendor")}
                </label>
                <select
                  id="item-preferred-vendor"
                  value={formData.preferred_vendor_id || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      preferred_vendor_id: e.target.value
                        ? parseInt(e.target.value, 10)
                        : null,
                    })
                  }
                  className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="">{t("items.form.vendorNone")}</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="item-category" className="block text-sm font-medium text-gray-300 mb-1">
                {t("items.form.category")}
              </label>
              <select
                id="item-category"
                value={formData.category_id || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    category_id: e.target.value
                      ? parseInt(e.target.value)
                      : null,
                  })
                }
                className="w-full px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white focus:border-blue-500 focus:outline-none"
              >
                <option value="">{t("items.form.noCategory")}</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Physical / Shipping */}
            <div className="border border-gray-700 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-gray-200 mb-3">
                {t("items.form.physical")}
              </h3>
              <div className="grid grid-cols-2 gap-4">
                {physicalFields.map((field) => (
                  <div key={field.name}>
                    <label
                      htmlFor={`item-${field.name.replace("_", "-")}`}
                      className="block text-sm font-medium text-gray-300 mb-1"
                    >
                      {field.label}
                      {formData.item_type === "packaging" && <RequiredIndicator />}
                    </label>
                    <input
                      id={`item-${field.name.replace("_", "-")}`}
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData[field.name]}
                      onChange={(e) =>
                        setFormData({ ...formData, [field.name]: e.target.value })
                      }
                      aria-invalid={!!errors[field.name]}
                      aria-describedby={
                        errors[field.name]
                          ? `item-${field.name.replace("_", "-")}-error`
                          : undefined
                      }
                      className={`w-full px-4 py-2 bg-gray-800 border rounded-lg text-white placeholder-gray-500 focus:outline-none ${
                        errors[field.name]
                          ? "border-red-500 focus:border-red-500"
                          : "border-gray-700 focus:border-blue-500"
                      }`}
                      placeholder="0.00"
                    />
                    {errors[field.name] && (
                      <p
                        id={`item-${field.name.replace("_", "-")}-error`}
                        role="alert"
                        className="text-red-400 text-sm mt-1"
                      >
                        {errors[field.name]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Pricing */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="item-standard-cost" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.standardCost")}
                </label>
                <input
                  id="item-standard-cost"
                  type="number"
                  step="0.01"
                  value={formData.standard_cost}
                  onChange={(e) =>
                    setFormData({ ...formData, standard_cost: e.target.value })
                  }
                  aria-invalid={!!errors.standard_cost}
                  aria-describedby={errors.standard_cost ? "item-standard-cost-error" : undefined}
                  className={`w-full px-4 py-2 bg-gray-800 border rounded-lg text-white placeholder-gray-500 focus:outline-none ${
                    errors.standard_cost
                      ? "border-red-500 focus:border-red-500"
                      : "border-gray-700 focus:border-blue-500"
                  }`}
                  placeholder="0.00"
                />
                {errors.standard_cost && (
                  <p id="item-standard-cost-error" role="alert" className="text-red-400 text-sm mt-1">
                    {errors.standard_cost}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="item-selling-price" className="block text-sm font-medium text-gray-300 mb-1">
                  {t("items.form.sellingPrice")}
                </label>
                <input
                  id="item-selling-price"
                  type="number"
                  step="0.01"
                  value={formData.selling_price}
                  onChange={(e) =>
                    setFormData({ ...formData, selling_price: e.target.value })
                  }
                  aria-invalid={!!errors.selling_price}
                  aria-describedby={errors.selling_price ? "item-selling-price-error" : undefined}
                  className={`w-full px-4 py-2 bg-gray-800 border rounded-lg text-white placeholder-gray-500 focus:outline-none ${
                    errors.selling_price
                      ? "border-red-500 focus:border-red-500"
                      : "border-gray-700 focus:border-blue-500"
                  }`}
                  placeholder="0.00"
                />
                {errors.selling_price && (
                  <p id="item-selling-price-error" role="alert" className="text-red-400 text-sm mt-1">
                    {errors.selling_price}
                  </p>
                )}
              </div>
            </div>

            {/* Purchase sources (Taobao etc.) — only after the item exists */}
            {(sourceItem?.id || editingItem?.id) && (
              <ProductSourcesSection productId={sourceItem?.id || editingItem?.id} />
            )}

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t border-gray-700">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-gray-800 border border-gray-700 rounded-lg text-gray-300 hover:bg-gray-700"
                disabled={loading}
              >
                {t("items.form.cancel")}
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
                disabled={loading}
              >
                {loading
                  ? t("items.form.saving")
                  : editingItem
                  ? t("items.form.update")
                  : t("items.form.create")}
              </button>
            </div>
          </form>

          {formData.procurement_type === "make" && (
            <div className="mt-4 p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-sm text-blue-300">
              {t("items.form.makeNote")}
            </div>
          )}
        </div>
    </Modal>
  );
}
