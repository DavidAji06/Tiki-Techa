"use client";

import { createContext, useCallback, useContext, useState, useSyncExternalStore, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { isDemoToken } from "@/lib/demoToken";

interface AuthContextType {
  token: string | null;
  /** username from the JWT's subject claim, or null when logged out */
  username: string | null;
  /** true while exploring the demo club, which never talks to the backend */
  demo: boolean;
  /** false until the token has been read from localStorage (always false during server render) */
  ready: boolean;
  /** true when the user was logged out because the backend rejected their token (e.g. it expired) */
  sessionExpired: boolean;
  login: (token: string) => void;
  logout: () => void;
  /**
   * fetch with the JWT attached. A 401 means the token is missing, invalid or expired: the user is
   * logged out and sent to /login. The response is still returned so callers can stop what they were doing.
   */
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  /**
   * The same, but never logs out. For endpoints the backend may not have yet: Spring Security answers
   * an unknown path with 401 (its error page needs a login too), which must not end the session.
   */
  probe: (input: string) => Promise<Response>;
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

/** Reads the subject (username) from a JWT's payload. Display only: the backend verifies the token. */
function usernameFromToken(token: string | null): string | null {
  if (!token) return null;
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).sub ?? null;
  } catch {
    return null;
  }
}
// undefined = not known yet (server render / hydration), as opposed to null = logged out
const getServerSnapshot = () => undefined;

export function AuthProvider({ children }: { children: ReactNode }) {
  const stored = useSyncExternalStore<string | null | undefined>(subscribe, getSnapshot, getServerSnapshot);
  const token = stored ?? null;
  const [sessionExpired, setSessionExpired] = useState(false);
  const router = useRouter();

  function login(newToken: string) {
    localStorage.setItem(TOKEN_KEY, newToken);
    setSessionExpired(false);
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      // the demo club runs entirely in the browser, so it works with no backend
      if (isDemoToken(token)) return (await import("@/lib/demo")).demoFetch(input, init);
      const headers = new Headers(init.headers);
      if (token) headers.set("Authorization", `Bearer ${token}`);
      const response = await fetch(input, { ...init, headers });
      if (response.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        setSessionExpired(Boolean(token));
        window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
        router.push("/login");
      }
      return response;
    },
    [token, router]
  );

  const probe = useCallback(
    async (input: string) => {
      if (isDemoToken(token)) return (await import("@/lib/demo")).demoFetch(input);
      return fetch(input, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    },
    [token]
  );

  return (
    <AuthContext.Provider
      value={{ token, username: usernameFromToken(token), demo: isDemoToken(token), ready: stored !== undefined, sessionExpired, login, logout, authFetch, probe }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
