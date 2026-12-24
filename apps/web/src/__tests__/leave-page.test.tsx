import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LeavePage from "@/app/(app)/leave/page";
import { renderWithProviders } from "./test-utils";

describe("Leave Page", () => {
  it("shows validation error when end date is before start date", async () => {
    renderWithProviders(<LeavePage />);

    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: "2027-03-10" },
    });
    fireEvent.change(screen.getByLabelText(/end date/i), {
      target: { value: "2027-03-08" },
    });
    fireEvent.change(screen.getByLabelText(/reason/i), {
      target: { value: "Spring family trip" },
    });
    fireEvent.click(screen.getByRole("button", { name: /submit leave request/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/end date must be on or after the start date/i)
      ).toBeInTheDocument();
    });
  });

  it("submits a valid leave request and displays confirmation", async () => {
    renderWithProviders(<LeavePage />);

    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: "2027-05-12" },
    });
    fireEvent.change(screen.getByLabelText(/end date/i), {
      target: { value: "2027-05-13" },
    });
    fireEvent.change(screen.getByLabelText(/reason/i), {
      target: { value: "Annual recharge break" },
    });
    fireEvent.click(screen.getByRole("button", { name: /submit leave request/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/leave request submitted successfully/i)
      ).toBeInTheDocument();
    });
  });
});
