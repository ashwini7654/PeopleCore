import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AIAssistantDrawer } from "@/components/ai-assistant-drawer";
import { renderWithProviders } from "./test-utils";

describe("AI Assistant Fallback & Error States", () => {
  const originalFlag = process.env.NEXT_PUBLIC_AI_ENABLED;

  afterEach(() => {
    process.env.NEXT_PUBLIC_AI_ENABLED = originalFlag;
  });

  it("displays disabled fallback banner when NEXT_PUBLIC_AI_ENABLED is false", async () => {
    process.env.NEXT_PUBLIC_AI_ENABLED = "false";

    renderWithProviders(
      <AIAssistantDrawer open={true} onClose={() => {}} userRole="Employee" />
    );

    expect(screen.getByText(/AI Disabled \(Fallback Mode\)/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/ask about leave, payroll, shifts/i);
    fireEvent.change(input, { target: { value: "What is the leave policy?" } });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/core hrms workflows remain fully available/i)
      ).toBeInTheDocument();
    });
  });

  it("handles simulated AI service error gracefully without blocking UI", async () => {
    process.env.NEXT_PUBLIC_AI_ENABLED = "true";

    renderWithProviders(
      <AIAssistantDrawer open={true} onClose={() => {}} userRole="Employee" />
    );

    const input = screen.getByPlaceholderText(/ask about leave, payroll, shifts/i);
    fireEvent.change(input, { target: { value: "Hello [simulate-error]" } });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/the ai service is temporarily unreachable/i)
      ).toBeInTheDocument();
    });
  });
});
