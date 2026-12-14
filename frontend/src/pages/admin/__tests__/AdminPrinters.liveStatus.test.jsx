/**
 * AdminPrinters merges Core MQTT live telemetry over stored printer rows so
 * the table/HUD show real status (printing / preparing) instead of a stale
 * "offline" from the last DB flush.
 */
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, it, expect, vi, beforeEach } from "vitest";

const { mocks } = vi.hoisted(() => ({
  mocks: { get: vi.fn(), isPro: false, features: [] },
}));

vi.mock("../../../hooks/useApi", () => {
  const api = { get: mocks.get, post: vi.fn(), patch: vi.fn(), del: vi.fn() };
  return { useApi: () => api };
});

vi.mock("../../../hooks/useFeatureFlags", () => ({
  useFeatureFlags: () => ({
    tier: mocks.isPro ? "professional" : "community",
    features: mocks.features,
    hasFeature: (feature) => mocks.isPro && mocks.features.includes(feature),
    isPro: mocks.isPro,
    isEnterprise: false,
    loading: false,
  }),
}));

vi.mock("../../../components/Toast", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

import AdminPrinters from "../AdminPrinters";

const corePrinter = {
  id: 1,
  name: "Leonardo",
  code: "PRT-001",
  brand: "bambulab",
  model: "P1S",
  status: "offline", // stale stored value
  active: true,
};

function routeGets({ livePrinters = null, proPrinters = null } = {}) {
  mocks.get.mockImplementation((path) => {
    if (path.startsWith("/api/v1/device/printers?")) {
      return Promise.resolve({ items: [corePrinter] });
    }
    if (path === "/api/v1/device/printers/live") {
      return Promise.resolve({
        printers: livePrinters ?? [
          { id: "1", status: "printing", state: "preparing", state_label: "Preparing" },
        ],
      });
    }
    if (path === "/api/v1/pro/filafarm/printers") {
      return Promise.resolve({
        printers: proPrinters ?? [
          { id: "1", status: "printing", state: "preparing", state_label: "Preparing" },
        ],
      });
    }
    if (path === "/api/v1/device/printers/active-work") return Promise.resolve({ printers: {} });
    if (path === "/api/v1/device/printers/brands/info") return Promise.resolve({ brands: [] });
    return Promise.resolve({ items: [] });
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminPrinters />
    </MemoryRouter>
  );
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.isPro = false;
  mocks.features = [];
  routeGets();
});

describe("AdminPrinters table view status", () => {
  it("shows Core MQTT live state in the table view", async () => {
    renderPage();

    expect(await screen.findByText("Preparing")).toBeInTheDocument();
    expect(screen.getByTestId("printer-status-1")).toHaveTextContent("Preparing");
    expect(screen.getByTestId("printer-status-1")).toHaveAttribute("aria-live", "polite");
    expect(mocks.get).toHaveBeenCalledWith("/api/v1/device/printers/live");
  });

  it("falls back to PRO FilaFarm when Core live is empty", async () => {
    mocks.isPro = true;
    mocks.features = ["filafarm"];
    routeGets({ livePrinters: [] });

    renderPage();

    expect(await screen.findByText("Preparing")).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith("/api/v1/device/printers/live");
    expect(mocks.get).toHaveBeenCalledWith("/api/v1/pro/filafarm/printers");
  });

  it("shows Core stored status when no live overlay is available", async () => {
    routeGets({ livePrinters: [] });

    renderPage();

    expect(await screen.findByTestId("printer-status-1")).toHaveTextContent("offline");
    expect(mocks.get).toHaveBeenCalledWith("/api/v1/device/printers/live");
    expect(mocks.get).not.toHaveBeenCalledWith("/api/v1/pro/filafarm/printers");
  });
});
