import { useState, useRef, useEffect } from "react";
import Modal from "./Modal";
import { useApi } from "../hooks/useApi";
import { useI18n } from "../hooks/useI18n";
import { useToast } from "./Toast";
import { slugifyCode } from "./qualityPlanEditor.utils";

const SEVERITIES = ["minor", "major", "critical"];

let _rowSeq = 0;
const blankRow = () => ({
  key: ++_rowSeq,
  code: "",
  codeTouched: false,
  characteristic: "",
  characteristic_type: "variable",
  nominal: "",
  lower_limit: "",
  upper_limit: "",
  unit: "",
  acceptance_criteria: "",
  severity: "",
});

const rowFromChar = (c) => ({
  key: ++_rowSeq,
  code: c.code ?? "",
  codeTouched: Boolean(c.code),
  characteristic: c.characteristic ?? "",
  characteristic_type: c.characteristic_type ?? "variable",
  nominal: c.nominal ?? "",
  lower_limit: c.lower_limit ?? "",
  upper_limit: c.upper_limit ?? "",
  unit: c.unit ?? "",
  acceptance_criteria: c.acceptance_criteria ?? "",
  severity: c.severity ?? "",
});

const inputCls =
  "w-full rounded-md bg-[var(--bg-secondary)] border border-[var(--border-subtle)] px-2 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-cyan-500/50";
const labelCls = "block text-xs font-medium text-[var(--text-muted)] mb-1";

/**
 * QualityPlanEditor — create or edit a per-product (or template) quality plan
 * and its characteristic grid. PR-5b (#784).
 *
 * Props:
 *   plan    — existing plan to edit, or null/undefined to create
 *   onClose — dismiss without saving
 *   onSaved — called after a successful create/update
 */
export default function QualityPlanEditor({ plan, onClose, onSaved }) {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const isEdit = Boolean(plan?.id);

  const [isTemplate, setIsTemplate] = useState(plan?.is_template ?? false);
  const [productId, setProductId] = useState(plan?.product_id ?? null);
  const [productLabel, setProductLabel] = useState("");
  const [code, setCode] = useState(plan?.code ?? "");
  const [name, setName] = useState(plan?.name ?? "");
  const [version, setVersion] = useState(plan?.version ?? 1);
  const [revision, setRevision] = useState(plan?.revision ?? "1.0");
  const [effectiveDate, setEffectiveDate] = useState(plan?.effective_date ?? "");
  const [isActive, setIsActive] = useState(plan?.is_active ?? true);
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [rows, setRows] = useState(() =>
    plan?.characteristics?.length
      ? plan.characteristics.map(rowFromChar)
      : [blankRow()]
  );

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  // Product typeahead state
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [queried, setQueried] = useState(""); // term the current results belong to

  // Resolve the initial product's human-readable label once (edit mode).
  const initialLabelLoaded = useRef(false);
  useEffect(() => {
    if (initialLabelLoaded.current) return;
    initialLabelLoaded.current = true;
    if (isTemplate || productId == null) return;
    let active = true;
    api
      .get(`/api/v1/items/${productId}`)
      .then((item) => {
        if (active) setProductLabel(`${item.sku} — ${item.name}`);
      })
      .catch(() => {
        /* fall back to productFallback below */
      });
    return () => {
      active = false;
    };
  }, [api, isTemplate, productId]);

  // Debounced server-side product search (scales to any catalog; no silent cap).
  // All state updates happen inside the debounce callback so nothing is set
  // synchronously in the effect body; result UI is gated on `search` in render.
  useEffect(() => {
    if (isTemplate) return;
    const q = search.trim();
    if (!q) return;
    let active = true;
    const tmr = setTimeout(async () => {
      if (active) setSearching(true);
      try {
        const data = await api.get(
          `/api/v1/items?search=${encodeURIComponent(q)}&active_only=true&limit=25`
        );
        if (active) setResults(data.items || []);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) {
          setQueried(q);
          setSearching(false);
        }
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(tmr);
    };
  }, [search, isTemplate, api]);

  const updateRow = (key, patch) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, blankRow()]);
  const removeRow = (key) => setRows((rs) => rs.filter((r) => r.key !== key));

  // Switching to "attribute" clears the spec-limit fields (they're meaningless
  // for pass/fail); switching back to "variable" clears acceptance criteria.
  const setRowType = (key, type) =>
    updateRow(
      key,
      type === "attribute"
        ? { characteristic_type: type, nominal: "", lower_limit: "", upper_limit: "", unit: "" }
        : { characteristic_type: type, acceptance_criteria: "" }
    );

  // Auto-fill the code from the name on blur, unless the user has set one.
  const onCharacteristicBlur = (row) => {
    if (!row.codeTouched && !row.code.trim() && row.characteristic.trim()) {
      updateRow(row.key, { code: slugifyCode(row.characteristic) });
    }
  };

  const pickProduct = (item) => {
    setProductId(item.id);
    setProductLabel(`${item.sku} — ${item.name}`);
    setSearch("");
    setResults([]);
    setQueried("");
  };

  const onToggleTemplate = (checked) => {
    setIsTemplate(checked);
    if (checked) {
      setProductId(null);
      setProductLabel("");
      setSearch("");
      setResults([]);
      setQueried("");
      setSearching(false);
    }
  };

  const buildPayload = () => {
    // Validate header fields that have non-null persisted values, so a cleared
    // or zeroed field can't silently overwrite a stored value on edit.
    const parsedVersion = Number(version);
    if (!Number.isInteger(parsedVersion) || parsedVersion < 1) {
      throw new Error(t("quality.editor.error.version"));
    }
    const trimmedRevision = revision.trim();
    if (!trimmedRevision) {
      throw new Error(t("quality.editor.error.revision"));
    }

    const cleaned = [];
    for (const r of rows) {
      const ch = r.characteristic.trim();
      const isAttr = r.characteristic_type === "attribute";
      const anyData =
        ch ||
        r.code.trim() ||
        r.nominal !== "" ||
        r.lower_limit !== "" ||
        r.upper_limit !== "" ||
        r.unit.trim() ||
        r.acceptance_criteria.trim() ||
        r.severity;
      if (!anyData) continue; // skip an untouched scaffold row
      if (!ch) throw new Error(t("quality.editor.error.characteristicName"));
      if (
        !isAttr &&
        r.lower_limit !== "" &&
        r.upper_limit !== "" &&
        Number(r.lower_limit) > Number(r.upper_limit)
      ) {
        throw new Error(t("quality.editor.error.limitOrder", { name: ch }));
      }
      cleaned.push(r);
    }
    const codes = cleaned.map((r) => r.code.trim()).filter(Boolean);
    const dupe = codes.find((c, i) => codes.indexOf(c) !== i);
    if (dupe) throw new Error(t("quality.editor.error.duplicateCode", { code: dupe }));

    return {
      product_id: isTemplate ? null : productId,
      code: code.trim(),
      name: name.trim(),
      version: parsedVersion,
      revision: trimmedRevision,
      is_active: isActive,
      is_template: isTemplate,
      effective_date: effectiveDate || null,
      notes: notes.trim() || null,
      characteristics: cleaned.map((r, idx) => {
        // Attribute (pass/fail) rows carry no spec limits/unit; variable rows
        // carry no acceptance criteria. Force the irrelevant fields null so the
        // backend never sees a stale value the other type left behind.
        const isAttr = r.characteristic_type === "attribute";
        return {
          code: r.code.trim() || null,
          characteristic: r.characteristic.trim(),
          characteristic_type: r.characteristic_type,
          nominal: isAttr || r.nominal === "" ? null : r.nominal,
          lower_limit: isAttr || r.lower_limit === "" ? null : r.lower_limit,
          upper_limit: isAttr || r.upper_limit === "" ? null : r.upper_limit,
          unit: isAttr ? null : r.unit.trim() || null,
          acceptance_criteria: isAttr
            ? r.acceptance_criteria.trim() || null
            : null,
          severity: r.severity || null,
          sequence: idx,
        };
      }),
    };
  };

  const handleSave = async () => {
    setFormError(null);
    if (!name.trim()) {
      setFormError(t("quality.editor.error.nameRequired"));
      return;
    }
    if (!code.trim()) {
      setFormError(t("quality.editor.error.codeRequired"));
      return;
    }
    if (!isTemplate && productId == null) {
      setFormError(t("quality.editor.error.productRequired"));
      return;
    }
    let payload;
    try {
      payload = buildPayload();
    } catch (e) {
      setFormError(e.message);
      return;
    }
    setSaving(true);
    try {
      if (isEdit) {
        await api.patch(`/api/v1/quality-plans/${plan.id}`, payload);
      } else {
        await api.post(`/api/v1/quality-plans`, payload);
      }
      toast.success(
        isEdit
          ? t("quality.editor.toast.updated")
          : t("quality.editor.toast.created")
      );
      onSaved?.();
    } catch (err) {
      setFormError(err?.message || t("quality.editor.error.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const title = isEdit
    ? t("quality.editor.titleEdit")
    : t("quality.editor.titleNew");

  return (
    <Modal
      isOpen
      onClose={onClose}
      disableClose={saving}
      title={title}
      className="w-full max-w-3xl"
    >
      <div className="flex flex-col max-h-[85vh]" data-zh-skip>
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t("quality.editor.close")}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4 overflow-y-auto space-y-5">
          {formError && (
            <div
              role="alert"
              className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-400 text-sm"
            >
              {formError}
            </div>
          )}

          {/* Scope */}
          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={isTemplate}
                onChange={(e) => onToggleTemplate(e.target.checked)}
                className="rounded border-[var(--border-subtle)]"
              />
              {t("quality.editor.template")}
            </label>

            {!isTemplate && (
              <div>
                <label className={labelCls} htmlFor="qp-product-search">
                  {t("quality.editor.product")}
                </label>
                {productId != null && (
                  <div className="mb-2 text-sm text-[var(--text-secondary)]">
                    {t("quality.editor.selected")}{" "}
                    <span className="text-[var(--text-primary)] font-medium">
                      {productLabel ||
                        t("quality.editor.productFallback", { id: productId })}
                    </span>
                  </div>
                )}
                <input
                  id="qp-product-search"
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("quality.editor.searchPlaceholder")}
                  className={inputCls}
                />
                {search.trim() && searching && (
                  <div
                    role="status"
                    className="mt-1 text-xs text-[var(--text-muted)]"
                  >
                    {t("quality.editor.searching")}
                  </div>
                )}
                {/* Gate results on `queried === search` so a previous term's
                    results aren't shown (and clickable) while a newer search is
                    in flight — a stale click would pick the wrong product. */}
                {search.trim() && queried === search.trim() && results.length > 0 && (
                  // A list of buttons (not a multi-row <select>): arrowing a
                  // sized select fires onChange per keypress and would commit +
                  // unmount on the first option, trapping keyboard users.
                  <ul
                    aria-label={t("quality.editor.matchingProducts")}
                    className="mt-1 max-h-48 overflow-y-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-secondary)] divide-y divide-[var(--border-subtle)]"
                  >
                    {results.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => pickProduct(item)}
                          className="w-full text-left px-2 py-1.5 text-sm text-[var(--text-primary)] hover:bg-[var(--bg-card)] focus:bg-[var(--bg-card)] focus:outline-none"
                        >
                          {item.sku} — {item.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {search.trim() &&
                  !searching &&
                  queried === search.trim() &&
                  results.length === 0 && (
                    <div
                      role="status"
                      className="mt-1 text-xs text-[var(--text-muted)]"
                    >
                      {t("quality.editor.noMatching")}
                    </div>
                  )}
              </div>
            )}
          </div>

          {/* Plan header fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls} htmlFor="qp-code">
                {t("quality.editor.code")}
              </label>
              <input
                id="qp-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t("quality.editor.codePlaceholder")}
                maxLength={50}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="qp-name">
                {t("quality.editor.name")}
              </label>
              <input
                id="qp-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("quality.editor.namePlaceholder")}
                maxLength={200}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="qp-version">
                  {t("quality.editor.version")}
                </label>
                <input
                  id="qp-version"
                  type="number"
                  min={1}
                  step={1}
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="qp-revision">
                  {t("quality.editor.revision")}
                </label>
                <input
                  id="qp-revision"
                  type="text"
                  value={revision}
                  onChange={(e) => setRevision(e.target.value)}
                  maxLength={20}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls} htmlFor="qp-effective">
                {t("quality.editor.effectiveDate")}
              </label>
              <input
                id="qp-effective"
                type="date"
                value={effectiveDate || ""}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className={labelCls} htmlFor="qp-notes">
              {t("quality.editor.notes")}
            </label>
            <textarea
              id="qp-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputCls}
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-[var(--border-subtle)]"
            />
            {t("quality.editor.active")}
          </label>

          {/* Characteristic grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)] uppercase tracking-wider">
                {t("quality.editor.characteristics")}
              </h3>
              <button
                type="button"
                onClick={addRow}
                className="text-xs px-2 py-1 rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]"
              >
                {t("quality.editor.addCharacteristic")}
              </button>
            </div>
            <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-lg">
              <table className="w-full text-sm min-w-[820px]">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-left">
                    <th className="px-2 py-2 text-[var(--text-muted)] font-medium">
                      {t("quality.editor.col.code")}
                    </th>
                    <th className="px-2 py-2 text-[var(--text-muted)] font-medium">
                      {t("quality.editor.col.characteristic")}
                    </th>
                    <th className="px-2 py-2 text-[var(--text-muted)] font-medium">
                      {t("quality.editor.col.type")}
                    </th>
                    <th className="px-2 py-2 text-[var(--text-muted)] font-medium">
                      {t("quality.editor.col.nominal")}
                    </th>
                    <th className="px-2 py-2 text-[var(--text-muted)] font-medium">
                      {t("quality.editor.col.lsl")}
                    </th>
                    <th className="px-2 py-2 text-[var(--text-muted)] font-medium">
                      {t("quality.editor.col.usl")}
                    </th>
                    <th className="px-2 py-2 text-[var(--text-muted)] font-medium">
                      {t("quality.editor.col.unit")}
                    </th>
                    <th className="px-2 py-2 text-[var(--text-muted)] font-medium">
                      {t("quality.editor.col.severity")}
                    </th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={r.code}
                          onChange={(e) =>
                            updateRow(r.key, {
                              code: e.target.value,
                              codeTouched: true,
                            })
                          }
                          placeholder={t("quality.editor.placeholder.auto")}
                          maxLength={50}
                          aria-label={t("quality.editor.aria.code")}
                          className={`${inputCls} min-w-[7rem]`}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={r.characteristic}
                          onChange={(e) =>
                            updateRow(r.key, { characteristic: e.target.value })
                          }
                          onBlur={() => onCharacteristicBlur(r)}
                          maxLength={100}
                          aria-label={t("quality.editor.aria.name")}
                          className={`${inputCls} min-w-[10rem]`}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          value={r.characteristic_type}
                          onChange={(e) => setRowType(r.key, e.target.value)}
                          aria-label={t("quality.editor.aria.type")}
                          className={`${inputCls} min-w-[7rem]`}
                        >
                          <option value="variable">
                            {t("quality.editor.type.variable")}
                          </option>
                          <option value="attribute">
                            {t("quality.editor.type.attribute")}
                          </option>
                        </select>
                      </td>
                      {r.characteristic_type === "attribute" ? (
                        <td className="px-2 py-1.5" colSpan={4}>
                          <input
                            type="text"
                            value={r.acceptance_criteria}
                            onChange={(e) =>
                              updateRow(r.key, {
                                acceptance_criteria: e.target.value,
                              })
                            }
                            placeholder={t(
                              "quality.editor.placeholder.acceptance"
                            )}
                            aria-label={t("quality.editor.aria.acceptance")}
                            className={`${inputCls} min-w-[12rem]`}
                          />
                        </td>
                      ) : (
                        <>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              step="any"
                              value={r.nominal}
                              onChange={(e) =>
                                updateRow(r.key, { nominal: e.target.value })
                              }
                              aria-label={t("quality.editor.aria.nominal")}
                              className={`${inputCls} min-w-[5rem]`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              step="any"
                              value={r.lower_limit}
                              onChange={(e) =>
                                updateRow(r.key, { lower_limit: e.target.value })
                              }
                              aria-label={t("quality.editor.aria.lsl")}
                              className={`${inputCls} min-w-[5rem]`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              step="any"
                              value={r.upper_limit}
                              onChange={(e) =>
                                updateRow(r.key, { upper_limit: e.target.value })
                              }
                              aria-label={t("quality.editor.aria.usl")}
                              className={`${inputCls} min-w-[5rem]`}
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="text"
                              value={r.unit}
                              onChange={(e) =>
                                updateRow(r.key, { unit: e.target.value })
                              }
                              maxLength={20}
                              aria-label={t("quality.editor.aria.unit")}
                              className={`${inputCls} min-w-[4rem]`}
                            />
                          </td>
                        </>
                      )}
                      <td className="px-2 py-1.5">
                        <select
                          value={r.severity}
                          onChange={(e) =>
                            updateRow(r.key, { severity: e.target.value })
                          }
                          aria-label={t("quality.editor.aria.severity")}
                          className={`${inputCls} min-w-[6rem]`}
                        >
                          <option value="">
                            {t("quality.editor.severity.none")}
                          </option>
                          {SEVERITIES.map((s) => (
                            <option key={s} value={s}>
                              {t(`quality.editor.severity.${s}`)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeRow(r.key)}
                          aria-label={t("quality.editor.aria.remove")}
                          className="text-[var(--text-muted)] hover:text-red-400 px-1"
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-2 py-4 text-center text-[var(--text-muted)]"
                      >
                        {t("quality.editor.emptyCharacteristics")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {t("quality.editor.codeHint")}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-md text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] disabled:opacity-50"
          >
            {t("quality.editor.cancel")}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-md text-sm font-medium bg-cyan-600 text-white hover:bg-cyan-500 disabled:opacity-50"
          >
            {saving
              ? t("quality.editor.saving")
              : isEdit
                ? t("quality.editor.saveChanges")
                : t("quality.editor.createPlan")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
