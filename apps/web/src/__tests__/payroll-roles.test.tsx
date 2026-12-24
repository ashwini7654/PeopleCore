import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import PayrollPage from "@/app/(app)/payroll/page";
import { renderWithProviders } from "./test-utils";

describe("Payroll Role-Boundary Visibility", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("hides Salary Components and Payroll Runs tabs for Employee role", async () => {
    window.localStorage.setItem(
      "peoplecore_auth_user",
      JSON.stringify({
        id: "emp-101",
        employeeId: "emp-101",
        name: "Jordan Taylor",
        email: "jordan.taylor@peoplecore.io",
        role: "Employee",
        department: "Engineering",
        title: "Senior Product Engineer",
        avatarInitials: "JT",
      })
    );

    renderWithProviders(<PayrollPage />);

    await waitFor(() => {
      expect(screen.getByText(/my payslips/i)).toBeInTheDocument();
    });

    expect(screen.queryByRole("tab", { name: /salary components/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /payroll runs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /approve run/i })).not.toBeInTheDocument();
  });

  it("shows Salary Components and Payroll Runs tabs for Payroll Specialist", async () => {
    window.localStorage.setItem(
      "peoplecore_auth_user",
      JSON.stringify({
        id: "emp-104",
        employeeId: "emp-104",
        name: "Priya Nair",
        email: "priya.nair@peoplecore.io",
        role: "Payroll Specialist",
        department: "Finance & Payroll",
        title: "Lead Payroll & Compliance Specialist",
        avatarInitials: "PN",
      })
    );

    renderWithProviders(<PayrollPage />);

    const componentsTab = await screen.findByRole("tab", { name: /salary components/i });
    const runsTab = await screen.findByRole("tab", { name: /payroll runs/i });

    fireEvent.click(componentsTab);
    expect(await screen.findByText(/BASE/)).toBeInTheDocument();

    fireEvent.click(runsTab);
    expect(await screen.findByText(/payroll run summary/i)).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /approve run/i })).toBeInTheDocument();
  });
});
