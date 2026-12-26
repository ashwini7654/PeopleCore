"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { clearAuthTokens, setAuthTokens, tryApiRequest } from "@/lib/api/http";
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
        setUser(null);
      }
    } catch {
      setUser(null);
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

  const syncLiveSession = async (email: string, password = "Password123!") => {
    const res = await tryApiRequest<{
      accessToken: string;
      refreshToken: string;
    }>("/api/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) {
      setAuthTokens(res.data.accessToken, res.data.refreshToken);
    }
  };

  const login = (email: string, role: UserRole) => {
    const userObj = employeeToAuthUser(role, { email });
    persistUser(userObj);
    void syncLiveSession(email || userObj.email);
  };

  const signup = (name: string, email: string, role: UserRole, department = "Engineering") => {
    const userObj = employeeToAuthUser(role, { name, email, department });
    persistUser(userObj);
    void tryApiRequest<{ accessToken: string; refreshToken: string }>("/api/v1/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name,
        email,
        password: "Password123!",
        department,
        role: role.toLowerCase().replace(/\s+/g, "_"),
      }),
    }).then((res) => {
      if (res.ok) {
        setAuthTokens(res.data.accessToken, res.data.refreshToken);
      }
    });
  };

  const switchRole = (role: UserRole) => {
    const userObj = employeeToAuthUser(role);
    persistUser(userObj);
    void syncLiveSession(userObj.email);
  };

  const logout = () => {
    clearAuthTokens();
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
