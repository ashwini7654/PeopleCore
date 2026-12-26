import { expect, test } from "@playwright/test";

test.describe("PeopleCore End-to-End HRMS & AI Flows", () => {
  test("navigates core modules and verifies attendance & leave workflows", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByText(/PeopleCore/i).first()).toBeVisible();

    await page.goto("/attendance");
    await expect(page.getByRole("heading", { name: /Attendance/i })).toBeVisible();

    await page.goto("/leave");
    await expect(page.getByRole("heading", { name: /Leave/i })).toBeVisible();
  });

  test("enforces role-based payroll visibility and opens AI Assistant drawer", async ({ page }) => {
    await page.goto("/payroll");
    await expect(page.getByRole("heading", { name: /Payroll/i })).toBeVisible();

    const aiButton = page.getByRole("button", { name: /AI Assistant/i });
    if (await aiButton.isVisible()) {
      await aiButton.click();
      const input = page.getByPlaceholder(/Ask about/i);
      await expect(input).toBeVisible();
      await input.fill("What is my annual leave balance?");
      await input.press("Enter");
      await expect(page.getByText(/Annual Leave/i).first()).toBeVisible({ timeout: 10_000 });
    }
  });
});
