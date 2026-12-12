/**
 * MaintenanceModal - Log past maintenance OR schedule a maintenance window.
 *
 * Extracted from AdminPrinters.jsx (ARCHITECT-002).
 *
 * SCHED-7: adds a "Schedule Window" tab — planned downtime becomes a
 * first-class block the scheduler treats as busy time. The tab also lists
 * upcoming (blocking) windows with cancel / complete actions; completing a
 * window writes the MaintenanceLog entry server-side.
 *
 * datetime-local convention: inputs are seeded ONLY via toLocalInputValue
 * (local wall time) and submitted via new Date(localValue).toISOString().
 *
 * All API calls go through useApi (shared client: silent token refresh,
 * 401 bounce to login, app-wide error events) — never raw fetch.
 *
 * Props:
 *   printers          — printer list for the selector
 *   selectedPrinterId — preselected printer (optional)
 *   initialMode       — "log" | "schedule" (default "log")
 *   onClose           — () => void
 *   onSave            — () => void (maintenance logged; parent closes + refreshes)
 *   onWindowsChanged  — () => void (optional; a window was created/cancelled/completed)
 */
import { useState, useEffect, useCallback } from "react";
import { useApi } from "../../hooks/useApi";
import { useToast } from "../Toast";
import { useI18n } from "../../hooks/useI18n";
import { toLocalInputValue, parseDateTime } from "../../utils/formatting";
import Modal from "../Modal";

const MAINTENANCE_TYPES = [
  { value: "routine", labelKey: "printers.maintModal.type.routine" },
  { value: "repair", labelKey: "printers.maintModal.type.repair" },
  { value: "calibration", labelKey: "printers.maintModal.type.calibration" },
  { value: "cleaning", labelKey: "printers.maintModal.type.cleaning" },
];

const inputClass =
  "w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-orange-500";
const placeholderInputClass = `${inputClass} placeholder-gray-500`;

function fmtWindowTime(value) {
  const d = parseDateTime(value);
  if (!d || Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function MaintenanceModal({
  printers,
  selectedPrinterId,
  initialMode = "log",
  onClose,
  onSave,
  onWindowsChanged,
}) {
  const api = useApi();
  const toast = useToast();
  const { t } = useI18n();
  const [mode, setMode] = useState(initialMode); // log | schedule
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    printer_id: selectedPrinterId || "",
    maintenance_type: "routine",
    description: "",
    performed_by: "",
    performed_at: toLocalInputValue(new Date()),
    next_due_at: "",
    cost: "",
    downtime_minutes: "",
    parts_used: "",
    notes: "",
  });

  // --- Schedule Window state (SCHED-7) ---
  // Lazy initializer: seeds start = now, end = +1h, both as local wall
  // time via toLocalInputValue (the datetime-local contract).
  const [windowForm, setWindowForm] = useState(() => {
    const seed = new Date();
    return {
      printer_id: selectedPrinterId || "",
      starts_at: toLocalInputValue(seed),
      ends_at: toLocalInputValue(new Date(seed.getTime() + 60 * 60 * 1000)),
      reason: "",
    };
  });
  const [windows, setWindows] = useState([]);
  // Starts true (list fetch fires when the schedule tab opens) and is only
  // flipped from async continuations — no synchronous setState in effects.
  const [windowsLoading, setWindowsLoading] = useState(true);
  // window id with an action (cancel/complete) in flight — disables its buttons
  const [windowActionId, setWindowActionId] = useState(null);

  const fetchWindows = useCallback(async () => {
    try {
      // Default listing = blocking windows only (scheduled / in_progress)
      const data = await api.get("/api/v1/maintenance-windows");
      setWindows(data?.items || []);
    } catch (err) {
      toast.error(err.message || t("printers.maintModal.toast.windowsLoadFailed"));
    } finally {
      setWindowsLoading(false);
    }
  }, [api, toast, t]);

  useEffect(() => {
    if (mode === "schedule") {
      fetchWindows();
    }
  }, [mode, fetchWindows]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.printer_id) {
      toast.error(t("printers.maintModal.toast.selectPrinter"));
      return;
    }

    setLoading(true);

    try {
      const payload = {
        maintenance_type: form.maintenance_type,
        description: form.description || null,
        performed_by: form.performed_by || null,
        performed_at: form.performed_at ? new Date(form.performed_at).toISOString() : new Date().toISOString(),
        next_due_at: form.next_due_at ? new Date(form.next_due_at).toISOString() : null,
        cost: form.cost ? parseFloat(form.cost) : null,
        downtime_minutes: form.downtime_minutes ? parseInt(form.downtime_minutes) : null,
        parts_used: form.parts_used || null,
        notes: form.notes || null,
      };

      await api.post(
        `/api/v1/maintenance/printers/${form.printer_id}/maintenance`,
        payload
      );

      toast.success(t("printers.maintModal.toast.logged"));
      onSave();
    } catch (err) {
      toast.error(err.message || t("printers.maintModal.toast.logFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();

    if (!windowForm.printer_id) {
      toast.error(t("printers.maintModal.toast.selectPrinter"));
      return;
    }
    if (!windowForm.starts_at || !windowForm.ends_at) {
      toast.error(t("printers.maintModal.toast.timesRequired"));
      return;
    }
    if (new Date(windowForm.ends_at) <= new Date(windowForm.starts_at)) {
      toast.error(t("printers.maintModal.toast.endAfterStart"));
      return;
    }

    setLoading(true);
    try {
      const payload = {
        printer_id: parseInt(windowForm.printer_id),
        starts_at: new Date(windowForm.starts_at).toISOString(),
        ends_at: new Date(windowForm.ends_at).toISOString(),
        reason: windowForm.reason || null,
      };

      await api.post("/api/v1/maintenance-windows", payload);

      toast.success(t("printers.maintModal.toast.windowScheduled"));
      await fetchWindows();
      onWindowsChanged?.();
    } catch (err) {
      toast.error(err.message || t("printers.maintModal.toast.windowScheduleFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleWindowAction = async (windowId, action) => {
    setWindowActionId(windowId);
    try {
      // complete: server defaults (routine type, current user, window-span
      // downtime) — the detailed MaintenanceLog form stays on the Log tab.
      await api.post(`/api/v1/maintenance-windows/${windowId}/${action}`, {});
      toast.success(
        action === "cancel"
          ? t("printers.maintModal.toast.windowCancelled")
          : t("printers.maintModal.toast.windowCompleted")
      );
      await fetchWindows();
      onWindowsChanged?.();
    } catch (err) {
      toast.error(err.message || t("printers.maintModal.toast.windowActionFailed", { action }));
    } finally {
      setWindowActionId(null);
    }
  };

  const printerName = (printerId) => {
    const p = printers.find((x) => x.id === printerId);
    return p
      ? `${p.name} (${p.code})`
      : t("printers.maintenance.printerFallback", { id: printerId });
  };

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title={t("printers.maintModal.title")}
      className="w-full max-w-lg max-h-[90vh] overflow-y-auto"
      disableClose={loading}
    >
      <div data-zh-skip>
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-xl font-bold text-white">
            {mode === "log"
              ? t("printers.maintenance.logMaintenance")
              : t("printers.maintModal.titleSchedule")}
          </h2>
          <p className="text-gray-400 text-sm mt-1">
            {mode === "log"
              ? t("printers.maintModal.subtitleLog")
              : t("printers.maintModal.subtitleSchedule")}
          </p>
          {/* Mode tabs */}
          <div className="flex gap-1 mt-4 bg-gray-800 rounded-lg p-1 w-fit" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "log"}
              onClick={() => setMode("log")}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                mode === "log" ? "bg-orange-600 text-white" : "text-gray-400 hover:text-white"
              }`}
            >
              {t("printers.maintenance.logMaintenance")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "schedule"}
              onClick={() => setMode("schedule")}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                mode === "schedule" ? "bg-orange-600 text-white" : "text-gray-400 hover:text-white"
              }`}
            >
              {t("printers.maintenance.scheduleWindow")}
            </button>
          </div>
        </div>

        {mode === "log" ? (
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Printer Selection */}
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.printerRequired")}</label>
              <select
                value={form.printer_id}
                onChange={(e) => setForm({ ...form, printer_id: e.target.value })}
                required
                className={inputClass}
              >
                <option value="">{t("printers.maintModal.selectPrinter")}</option>
                {printers.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                ))}
              </select>
            </div>

            {/* Maintenance Type */}
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.typeRequired")}</label>
              <select
                value={form.maintenance_type}
                onChange={(e) => setForm({ ...form, maintenance_type: e.target.value })}
                required
                className={inputClass}
              >
                {MAINTENANCE_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>{t(type.labelKey)}</option>
                ))}
              </select>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.description")}</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder={t("printers.maintModal.descriptionPlaceholder")}
                className={placeholderInputClass}
              />
            </div>

            {/* Performed By */}
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.performedBy")}</label>
              <input
                type="text"
                value={form.performed_by}
                onChange={(e) => setForm({ ...form, performed_by: e.target.value })}
                placeholder={t("printers.maintModal.performedByPlaceholder")}
                className={placeholderInputClass}
              />
            </div>

            {/* Date/Time Row */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.performedAt")}</label>
                <input
                  type="datetime-local"
                  value={form.performed_at}
                  onChange={(e) => setForm({ ...form, performed_at: e.target.value })}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.nextDue")}</label>
                <input
                  type="datetime-local"
                  value={form.next_due_at}
                  onChange={(e) => setForm({ ...form, next_due_at: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>

            {/* Cost and Downtime Row */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.cost")}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.cost}
                  onChange={(e) => setForm({ ...form, cost: e.target.value })}
                  placeholder="0.00"
                  className={placeholderInputClass}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.downtimeMinutes")}</label>
                <input
                  type="number"
                  min="0"
                  value={form.downtime_minutes}
                  onChange={(e) => setForm({ ...form, downtime_minutes: e.target.value })}
                  placeholder="0"
                  className={placeholderInputClass}
                />
              </div>
            </div>

            {/* Parts Used */}
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.partsUsed")}</label>
              <input
                type="text"
                value={form.parts_used}
                onChange={(e) => setForm({ ...form, parts_used: e.target.value })}
                placeholder={t("printers.maintModal.partsUsedPlaceholder")}
                className={placeholderInputClass}
              />
              <p className="text-xs text-gray-500 mt-1">{t("printers.maintModal.partsUsedHint")}</p>
            </div>

            {/* Notes */}
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.notes")}</label>
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder={t("printers.maintModal.notesPlaceholder")}
                rows={2}
                className={placeholderInputClass}
              />
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-4 border-t border-gray-700">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2 text-gray-400 hover:text-white border border-gray-700 rounded-lg transition-colors"
              >
                {t("printers.maintModal.cancel")}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 bg-orange-600 hover:bg-orange-500 disabled:bg-orange-600/50 text-white px-4 py-2 rounded-lg transition-colors"
              >
                {loading ? t("printers.maintModal.saving") : t("printers.maintenance.logMaintenance")}
              </button>
            </div>
        </form>
        ) : (
        <div className="p-6 space-y-6">
          {/* Schedule Window form (SCHED-7) */}
          <form onSubmit={handleScheduleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.printerRequired")}</label>
              <select
                value={windowForm.printer_id}
                onChange={(e) => setWindowForm({ ...windowForm, printer_id: e.target.value })}
                required
                className={inputClass}
              >
                <option value="">{t("printers.maintModal.selectPrinter")}</option>
                {printers.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.starts")}</label>
                <input
                  type="datetime-local"
                  aria-label={t("printers.maintModal.starts")}
                  value={windowForm.starts_at}
                  onChange={(e) => setWindowForm({ ...windowForm, starts_at: e.target.value })}
                  required
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.ends")}</label>
                <input
                  type="datetime-local"
                  aria-label={t("printers.maintModal.ends")}
                  value={windowForm.ends_at}
                  onChange={(e) => setWindowForm({ ...windowForm, ends_at: e.target.value })}
                  required
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm text-gray-300 mb-1">{t("printers.maintModal.reason")}</label>
              <input
                type="text"
                value={windowForm.reason}
                onChange={(e) => setWindowForm({ ...windowForm, reason: e.target.value })}
                placeholder={t("printers.maintModal.reasonPlaceholder")}
                maxLength={255}
                className={placeholderInputClass}
              />
            </div>

            <div className="flex gap-3 pt-4 border-t border-gray-700">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 px-4 py-2 text-gray-400 hover:text-white border border-gray-700 rounded-lg transition-colors"
              >
                {t("printers.maintModal.close")}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 bg-orange-600 hover:bg-orange-500 disabled:bg-orange-600/50 text-white px-4 py-2 rounded-lg transition-colors"
              >
                {loading ? t("printers.maintModal.saving") : t("printers.maintenance.scheduleWindow")}
              </button>
            </div>
          </form>

          {/* Upcoming windows list */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-2">{t("printers.maintModal.upcomingTitle")}</h3>
            {windowsLoading ? (
              <p className="text-xs text-gray-500">{t("printers.maintModal.windowsLoading")}</p>
            ) : windows.length === 0 ? (
              <p className="text-xs text-gray-500">{t("printers.maintModal.windowsEmpty")}</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {windows.map((w) => (
                  <div
                    key={w.id}
                    className="bg-gray-800 border border-gray-700 rounded-lg p-3 flex items-start justify-between gap-3"
                    data-testid={`maintenance-window-${w.id}`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm text-white truncate">
                        {w.printer_id != null
                          ? printerName(w.printer_id)
                          : t("printers.maintModal.resourceFallback", { id: w.resource_id })}
                      </div>
                      <div className="text-xs text-gray-400">
                        {fmtWindowTime(w.starts_at)} → {fmtWindowTime(w.ends_at)}
                      </div>
                      <div className="text-[11px] text-gray-500 truncate">
                        {w.status === "in_progress"
                          ? t("printers.maintModal.inProgress")
                          : t("printers.maintModal.scheduled")}
                        {w.reason && ` · ${w.reason}`}
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleWindowAction(w.id, "complete")}
                        disabled={windowActionId === w.id}
                        title={t("printers.maintModal.completeTitle")}
                        className="px-2 py-1 text-xs rounded bg-green-600/80 hover:bg-green-600 disabled:opacity-50 text-white transition-colors"
                      >
                        {t("printers.maintModal.complete")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWindowAction(w.id, "cancel")}
                        disabled={windowActionId === w.id}
                        title={t("printers.maintModal.cancelWindowTitle")}
                        className="px-2 py-1 text-xs rounded border border-gray-600 text-gray-300 hover:text-white hover:border-gray-500 disabled:opacity-50 transition-colors"
                      >
                        {t("printers.maintModal.cancelWindow")}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    </Modal>
  );
}
