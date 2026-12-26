import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { AuthProvider } from "@/lib/auth/auth-context";
import { ROLE_DEFAULT_USER } from "@/lib/mock-data";

export function renderWithProviders(ui: React.ReactElement) {
  if (typeof window !== "undefined" && !window.localStorage.getItem("peoplecore_auth_user")) {
    const emp = ROLE_DEFAULT_USER.Employee;
    window.localStorage.setItem(
      "peoplecore_auth_user",
      JSON.stringify({
        id: emp.id,
        employeeId: emp.id,
        name: emp.name,
        email: emp.email,
        role: "Employee",
        department: emp.department,
        title: emp.title,
        avatarInitials: emp.avatarInitials,
      })
    );
  }

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{ui}</AuthProvider>
    </QueryClientProvider>
  );
}
