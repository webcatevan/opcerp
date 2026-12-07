import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { AiAutoConfirmProvider, useAiAutoConfirm } from "../AiAutoConfirmProvider";

function Probe({ onReady }) {
  const confirmAiAutoCall = useAiAutoConfirm();
  return (
    <button
      type="button"
      onClick={async () => {
        const ok = await confirmAiAutoCall({
          purpose: "解析发票明细",
          providerLabel: "DeepSeek",
        });
        onReady(ok);
      }}
    >
      trigger-auto
    </button>
  );
}

describe("AiAutoConfirmProvider", () => {
  it("resolves true when the user confirms an automatic AI call", async () => {
    let result;
    render(
      <AiAutoConfirmProvider>
        <Probe onReady={(ok) => { result = ok; }} />
      </AiAutoConfirmProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "trigger-auto" }));
    expect(await screen.findByText("确认调用 AI")).toBeInTheDocument();
    expect(screen.getByText(/DeepSeek/)).toBeInTheDocument();
    expect(screen.getByText(/解析发票明细/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "确认调用" }));
    await waitFor(() => expect(result).toBe(true));
    expect(screen.queryByText("确认调用 AI")).toBeNull();
  });

  it("resolves false when the user cancels", async () => {
    let result = true;
    render(
      <AiAutoConfirmProvider>
        <Probe onReady={(ok) => { result = ok; }} />
      </AiAutoConfirmProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "trigger-auto" }));
    await screen.findByText("确认调用 AI");
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    await waitFor(() => expect(result).toBe(false));
  });

  it("throws outside the provider", () => {
    function Bad() {
      useAiAutoConfirm();
      return null;
    }
    expect(() => render(<Bad />)).toThrow(/AiAutoConfirmProvider/);
  });
});
