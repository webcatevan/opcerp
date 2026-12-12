/**
 * ItemWizard constants — shared across item-wizard components.
 *
 * Extracted from ItemWizard.jsx (ARCHITECT-002)
 * Labels use labelKey / descriptionKey; translate at render with t().
 */

// Item type options
export const ITEM_TYPES = [
  { value: "finished_good", labelKey: "items.type.finished_good", color: "blue", defaultProcurement: "make" },
  { value: "component", labelKey: "items.type.component", color: "purple", defaultProcurement: "buy" },
  { value: "packaging", labelKey: "items.type.packaging", color: "teal", defaultProcurement: "buy" },
  { value: "supply", labelKey: "items.type.supply", color: "orange", defaultProcurement: "buy" },
  { value: "service", labelKey: "items.type.service", color: "green", defaultProcurement: "buy" },
  { value: "material", labelKey: "items.type.materialFilament", color: "yellow", defaultProcurement: "buy" },
];

// Procurement type options (Make vs Buy)
export const PROCUREMENT_TYPES = [
  {
    value: "make",
    labelKey: "items.form.procurement.make",
    color: "green",
    needsBom: true,
    descriptionKey: "items.wizard.proc.makeDesc",
  },
  {
    value: "buy",
    labelKey: "items.form.procurement.buy",
    color: "blue",
    needsBom: false,
    descriptionKey: "items.wizard.proc.buyDesc",
  },
  {
    value: "make_or_buy",
    labelKey: "items.form.procurement.makeOrBuy",
    color: "yellow",
    needsBom: true,
    descriptionKey: "items.wizard.proc.makeOrBuyDesc",
  },
];
