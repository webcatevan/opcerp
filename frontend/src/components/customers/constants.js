// Customer status options and styling (static for Tailwind purge safety)
// Labels use labelKey; translate at render with t().
export const STATUS_OPTIONS = [
  { value: "active", labelKey: "customers.status.active", color: "green" },
  { value: "inactive", labelKey: "customers.status.inactive", color: "gray" },
  { value: "suspended", labelKey: "customers.status.suspended", color: "red" },
];

const STATUS_CLASS = {
  green: "bg-green-500/20 text-green-400",
  gray: "bg-gray-500/20 text-gray-400",
  red: "bg-red-500/20 text-red-400",
};

export function getStatusStyle(status) {
  const found = STATUS_OPTIONS.find((s) => s.value === status);
  if (!found) return STATUS_CLASS.gray;
  return STATUS_CLASS[found.color];
}

// Payment terms — single source of truth for options + label keys
export const PAYMENT_TERMS_OPTIONS = [
  { value: "cod", labelKey: "customers.modal.terms.cod" },
  { value: "prepay", labelKey: "customers.modal.terms.prepay" },
  { value: "net15", labelKey: "customers.modal.terms.net15" },
  { value: "net30", labelKey: "customers.modal.terms.net30" },
  { value: "card_on_file", labelKey: "customers.modal.terms.cardOnFile" },
];

export const PAYMENT_TERMS_LABELS = Object.fromEntries(
  PAYMENT_TERMS_OPTIONS.map((o) => [o.value, o.labelKey])
);

// Format phone number as (XXX) XXX-XXXX
export const formatPhoneNumber = (value) => {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (digits.length === 0) return "";
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
};
