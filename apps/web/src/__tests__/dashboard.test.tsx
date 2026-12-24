import React from "react";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DashboardPage from "@/app/(app)/dashboard/page";
import { renderWithProviders } from "./test-utils";

describe("Dashboard Page", () => {
  it("renders role-aware welcome banner, KPI cards, and clock-in toggle", async () => {
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/welcome back/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/today's shift/i)).toBeInTheDocument();
    expect(screen.getByText(/annual leave left/i)).toBeInTheDocument();
    expect(screen.getByText(/latest net pay/i)).toBeInTheDocument();
    expect(screen.getByText(/performance cycle/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /clock in for shift/i })).toBeInTheDocument();
  });
});
