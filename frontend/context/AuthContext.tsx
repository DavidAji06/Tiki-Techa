"use client";

import { createContext, useContext, useSyncExternalStore, ReactNode } from "react";

interface AuthContextType {
  token: string | null;
  /** false until the token has been read from localStorage (always false during server render) */
  ready: boolean;
  login: (token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = "token";
const AUTH_CHANGE_EVENT = "auth-change";

// localStorage is an external store: subscribe to changes from this tab (custom event) and other tabs ("storage")
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(AUTH_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(AUTH_CHANGE_EVENT, onChange);
  };
}

const getSnapshot = () => localStorage.getItem(TOKEN_KEY);
// undefined = not known yet (server render / hydration), as opposed to null = logged out
const getServerSnapshot = () => undefined;

export function AuthProvider({ children }: { children: ReactNode }) {
  const stored = useSyncExternalStore<string | null | undefined>(subscribe, getSnapshot, getServerSnapshot);

  function login(newToken: string) {
    localStorage.setItem(TOKEN_KEY, newToken);
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }

  return (
    <AuthContext.Provider value={{ token: stored ?? null, ready: stored !== undefined, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
