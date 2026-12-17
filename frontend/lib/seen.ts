import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";

/**
 * What this manager saw here last time, so that a page can animate from there to what is true now.
 * Pass null while the value is still loading. before is null on a first visit; version goes up each
 * time the value changes while on screen.
 */
export function useSeen<T>(name: string, value: T | null): { before: T | null; version: number } {
  const { username } = useAuth();
  const key = `seen-${name}-${username}`;
  const json = value === null ? null : JSON.stringify(value);
  const [state, setState] = useState(() => ({ before: read<T>(key), json, version: 0 }));
  if (json !== null && json !== state.json) {
    setState(state.json === null ? { ...state, json } : { before: JSON.parse(state.json) as T, json, version: state.version + 1 });
  }
  useEffect(() => {
    if (json === null) return;
    try { localStorage.setItem(key, json); } catch { /* nothing to animate from next time */ }
  }, [key, json]);
  return state;
}

function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; }
}
