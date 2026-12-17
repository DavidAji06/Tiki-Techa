"use client";

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { apiUrl, errorText } from "@/lib/api";
import { COLOURS_KEY, Colours } from "@/lib/colours";

interface AccountContextType {
  /** null = hasn't picked any yet; undefined = not known (logged out, still loading, or it couldn't be loaded) */
  colours: Colours | null | undefined;
  /** Saves the choice. Throws an Error with a message for the user if that fails. */
  choose: (colours: Colours) => Promise<void>;
}

const AccountContext = createContext<AccountContextType | undefined>(undefined);

/** Dresses the whole page in a side's colours and remembers them for the next visit. */
function wear(colours: Colours | null) {
  if (colours) document.documentElement.dataset.colours = colours;
  else delete document.documentElement.dataset.colours;
  try {
    if (colours) localStorage.setItem(COLOURS_KEY, colours);
    else localStorage.removeItem(COLOURS_KEY);
  } catch { /* shown in the standard colours until the account loads next time */ }
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const { token, ready, authFetch } = useAuth();
  // remembers which token it belongs to, so a previous user's colours are never shown
  const [loaded, setLoaded] = useState<{ token: string; colours: Colours | null } | null>(null);
  const colours = token && loaded?.token === token ? loaded.colours : undefined;

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    authFetch(apiUrl("/api/account"))
      .then((res) => (res.ok ? res.json() : null))
      .then((account) => { if (!cancelled && account) setLoaded({ token, colours: account.colours }); })
      .catch(() => { /* the rest of the game still works */ });
    return () => { cancelled = true; };
  }, [token, authFetch]);

  useEffect(() => {
    if (ready && !token) wear(null);
    else if (colours !== undefined) wear(colours);
  }, [ready, token, colours]);

  const choose = useCallback(async (chosen: Colours) => {
    let res: Response;
    try {
      res = await authFetch(apiUrl("/api/account/colours"), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ colours: chosen }) });
    } catch {
      throw new Error("The game server isn't answering. Try again in a moment.");
    }
    if (!res.ok) throw new Error(await errorText(res, "Your colours couldn't be saved. Try again."));
    if (token) setLoaded({ token, colours: chosen });
  }, [token, authFetch]);

  const value = useMemo(() => ({ colours, choose }), [colours, choose]);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const context = useContext(AccountContext);
  if (!context) throw new Error("useAccount must be used within AccountProvider");
  return context;
}
