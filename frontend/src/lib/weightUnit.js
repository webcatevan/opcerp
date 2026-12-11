/** Shipping weight unit for item forms. Value is stored as-entered (no conversion). */

export function normalizeWeightUnit(unit) {
  return unit === "g" ? "g" : "oz";
}

export function weightFieldLabel(unit) {
  return normalizeWeightUnit(unit) === "g" ? "Weight (g)" : "Weight (oz)";
}
