import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LoginPage from "@/app/login/page";
import SignupPage from "@/app/signup/page";
import { renderWithProviders } from "./test-utils";

describe("Authentication Pages Validation", () => {
  it("shows validation errors on login when email is invalid or password is too short", async () => {
    renderWithProviders(<LoginPage />);

    const emailInput = screen.getByLabelText(/work email/i);
    const passwordInput = screen.getByLabelText(/password/i);

    fireEvent.change(emailInput, { target: { value: "not-an-email" } });
    fireEvent.change(passwordInput, { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/valid work email/i)).toBeInTheDocument();
      expect(screen.getByText(/at least 6 characters/i)).toBeInTheDocument();
    });
  });

  it("shows validation errors on signup when fields are incomplete", async () => {
    renderWithProviders(<SignupPage />);

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: "A" } });
    fireEvent.change(screen.getByLabelText(/work email/i), { target: { value: "bad" } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByText(/at least 2 characters/i)).toBeInTheDocument();
      expect(screen.getByText(/valid work email/i)).toBeInTheDocument();
      expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    });
  });
});
