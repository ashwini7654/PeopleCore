import React from "react";
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import AuditLogsPage from "@/app/(app)/audit-logs/page";
import DocumentsPage from "@/app/(app)/documents/page";
import OnboardingPage from "@/app/(app)/onboarding/page";
import { renderWithProviders } from "./test-utils";

describe("Audit Logs, Documents & Onboarding Role Guards", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("blocks Employee from Audit Logs and allows HR Officer", async () => {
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

    const { unmount } = renderWithProviders(<AuditLogsPage />);
    expect(await screen.findByText(/restricted compliance view/i)).toBeInTheDocument();
    unmount();

    window.localStorage.setItem(
      "peoplecore_auth_user",
      JSON.stringify({
        id: "emp-103",
        employeeId: "emp-103",
        name: "Marcus Sterling",
        email: "marcus.sterling@peoplecore.io",
        role: "HR Officer",
        department: "People Operations",
        title: "Director of People",
        avatarInitials: "MS",
      })
    );

    renderWithProviders(<AuditLogsPage />);
    expect(await screen.findByText(/LOCKED_PAYROLL_RUN/)).toBeInTheDocument();
  });

  it("scopes restricted documents away from Employee role", async () => {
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

    renderWithProviders(<DocumentsPage />);
    await waitFor(() => {
      expect(screen.getByText(/peoplecore employee handbook/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/payroll compliance & audit sop/i)).not.toBeInTheDocument();
  });

  it("renders onboarding and offboarding checklists", async () => {
    renderWithProviders(<OnboardingPage />);
    expect(await screen.findByText(/Hannah Brooks/)).toBeInTheDocument();
    expect(await screen.findByText(/Liam O'Connor/)).toBeInTheDocument();
  });
});
