/**
 * Confirms before automatic AI calls on business content.
 *
 * Policy:
 * - Explicit AI actions (user clicks「测试连接」「用 AI 识别」等) → no dialog.
 * - Automatic AI on content (upload/save/background triggers) → ConfirmDialog first.
 *
 * Usage:
 *   const confirmAiAutoCall = useAiAutoConfirm();
 *   if (!(await confirmAiAutoCall({ purpose: "解析发票明细", providerLabel: "DeepSeek" }))) return;
 *   await callAi(...);
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import ConfirmDialog from "../ConfirmDialog";

const AiAutoConfirmContext = createContext(null);

export function AiAutoConfirmProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const resolverRef = useRef(null);

  const close = useCallback((accepted) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setDialog(null);
    resolve?.(accepted);
  }, []);

  const confirmAiAutoCall = useCallback(({ purpose, providerLabel } = {}) => {
    // If a previous prompt is still open, reject it so callers don't hang.
    if (resolverRef.current) {
      resolverRef.current(false);
      resolverRef.current = null;
    }

    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setDialog({
        purpose: purpose || "处理当前业务内容",
        providerLabel: providerLabel || "已配置的 AI",
      });
    });
  }, []);

  const value = useMemo(() => confirmAiAutoCall, [confirmAiAutoCall]);

  return (
    <AiAutoConfirmContext.Provider value={value}>
      {children}
      <ConfirmDialog
        isOpen={Boolean(dialog)}
        title="确认调用 AI"
        message={
          dialog
            ? `系统将自动调用「${dialog.providerLabel}」以${dialog.purpose}。相关业务数据可能发送到该 AI 服务。是否继续？`
            : ""
        }
        confirmLabel="确认调用"
        cancelLabel="取消"
        confirmVariant="warning"
        onConfirm={() => close(true)}
        onCancel={() => close(false)}
      />
    </AiAutoConfirmContext.Provider>
  );
}

/**
 * @returns {(opts?: { purpose?: string, providerLabel?: string }) => Promise<boolean>}
 */
export function useAiAutoConfirm() {
  const confirmAiAutoCall = useContext(AiAutoConfirmContext);
  if (!confirmAiAutoCall) {
    throw new Error("useAiAutoConfirm must be used within AiAutoConfirmProvider");
  }
  return confirmAiAutoCall;
}

export default AiAutoConfirmProvider;
