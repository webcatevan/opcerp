/**
 * Re-export: confirm before automatic AI calls on business content.
 * Explicit AI buttons should call the API directly without this hook.
 */
export { useAiAutoConfirm, AiAutoConfirmProvider } from "../components/ai/AiAutoConfirmProvider";
