import { useI18n } from "../../../hooks/useI18n";

export function BambuddyMachinesTable({
  connected,
  linking,
  machineError,
  machines,
  onLink,
  onUnlink,
  unlinkingId,
}) {
  const { t } = useI18n();
  const mutationInProgress = linking || Boolean(unlinkingId);

  return (
    <section
      className="bg-gray-800/40 border border-gray-700 rounded-lg overflow-hidden"
      data-zh-skip
    >
      <div className="px-6 py-4 border-b border-gray-700 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">
            {t("bambuddy.machines.title")}
          </h2>
          <p className="text-sm text-gray-400">{t("bambuddy.machines.subtitle")}</p>
        </div>
        <span className="text-sm text-gray-400">
          {t("bambuddy.machines.count", { count: machines.length })}
        </span>
      </div>

      {machineError ? (
        <div className="p-6 text-sm text-red-300 bg-red-500/10 border-t border-red-500/20">
          {machineError}
        </div>
      ) : machines.length === 0 ? (
        <div className="p-8 text-center text-gray-400">
          {connected
            ? t("bambuddy.machines.emptyConnected")
            : t("bambuddy.machines.emptyDisconnected")}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-900/60 text-gray-400">
              <tr>
                <th className="py-3 px-4 text-left font-medium">
                  {t("bambuddy.machines.col.machine")}
                </th>
                <th className="py-3 px-4 text-left font-medium">
                  {t("bambuddy.machines.col.model")}
                </th>
                <th className="py-3 px-4 text-left font-medium">
                  {t("bambuddy.machines.col.ip")}
                </th>
                <th className="py-3 px-4 text-left font-medium">
                  {t("bambuddy.machines.col.status")}
                </th>
                <th className="py-3 px-4 text-left font-medium">
                  {t("bambuddy.machines.col.printer")}
                </th>
                <th className="py-3 px-4 text-right font-medium">
                  {t("bambuddy.machines.col.action")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {machines.map((machine) => (
                <tr key={machine.external_id} className="hover:bg-gray-700/30">
                  <td className="py-3 px-4 text-white font-medium">
                    {machine.name}
                    <div className="text-xs text-gray-500">{machine.external_id}</div>
                  </td>
                  <td className="py-3 px-4 text-gray-300">{machine.model || "-"}</td>
                  <td className="py-3 px-4 text-gray-300">
                    {machine.ip_address || "-"}
                  </td>
                  <td className="py-3 px-4">
                    <span className="inline-flex px-2 py-1 rounded-full border border-gray-600 text-gray-300 text-xs">
                      {machine.status || t("bambuddy.machines.unknown")}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-gray-300">
                    {machine.linked_printer ? (
                      <div>
                        <div className="text-white font-medium">
                          {machine.linked_printer.name}
                        </div>
                        <div className="text-xs text-gray-500">
                          {machine.linked_printer.code ||
                            t("bambuddy.machines.printerId", {
                              id: machine.linked_printer_id,
                            })}
                        </div>
                      </div>
                    ) : (
                      <span className="text-gray-500">
                        {t("bambuddy.machines.notLinked")}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {machine.linked_printer_id ? (
                      <button
                        type="button"
                        onClick={() => onUnlink(machine)}
                        disabled={mutationInProgress}
                        className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 disabled:bg-gray-800 disabled:text-gray-500 text-white rounded-md text-xs font-medium"
                      >
                        {unlinkingId === machine.external_id
                          ? t("bambuddy.machines.unlinking")
                          : t("bambuddy.machines.unlink")}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onLink(machine)}
                        disabled={mutationInProgress}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-800 disabled:text-gray-500 text-white rounded-md text-xs font-medium"
                      >
                        {t("bambuddy.machines.link")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
