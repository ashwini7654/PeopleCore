"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { ROLE_DEFAULT_USER } from "@/lib/mock-data";
import { AuthUser, UserRole } from "@/types/hrms";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, role: UserRole) => void;
  signup: (name: string, email: string, role: UserRole, department?: string) => void;
  switchRole: (role: UserRole) => void;
  logout: () => void;
}

const STORAGE_KEY = "peoplecore_auth_user";

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function employeeToAuthUser(role: UserRole, overrides?: Partial<AuthUser>): AuthUser {
  const emp = ROLE_DEFAULT_USER[role];
  return {
    id: emp.id,
    employeeId: emp.id,
    name: overrides?.name || emp.name,
    email: overrides?.email || emp.email,
    role,
    department: overrides?.department || emp.department,
    title: emp.title,
    avatarInitials:
      overrides?.name
        ?.split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || emp.avatarInitials,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setUser(JSON.parse(saved) as AuthUser);
      } else {
        // Default demo session so authenticated routes can be previewed smoothly
        setUser(employeeToAuthUser("Employee"));
      }
    } catch {
      setUser(employeeToAuthUser("Employee"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const persistUser = (nextUser: AuthUser | null) => {
    setUser(nextUser);
    try {
      if (nextUser) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  const login = (email: string, role: UserRole) => {
    persistUser(employeeToAuthUser(role, { email }));
  };

  const signup = (name: string, email: string, role: UserRole, department = "Engineering") => {
    persistUser(employeeToAuthUser(role, { name, email, department }));
  };

  const switchRole = (role: UserRole) => {
    persistUser(employeeToAuthUser(role));
  };

  const logout = () => {
    persistUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        login,
        signup,
        switchRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
