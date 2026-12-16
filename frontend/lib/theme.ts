import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";
const EVENT = "theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => (document.documentElement.dataset.theme as Theme) ?? "dark", () => "dark");
}

/** Switches theme, uncovering the new one in a circle from the click. */
export function setTheme(theme: Theme, at?: { x: number; y: number }) {
  const apply = () => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("theme", theme); } catch { /* not remembered */ }
    window.dispatchEvent(new Event(EVENT));
  };
  if (!at || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();
  const r = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y));
  document.startViewTransition(apply).ready.then(
    () => document.documentElement.animate(
      { clipPath: [`circle(0 at ${at.x}px ${at.y}px)`, `circle(${r}px at ${at.x}px ${at.y}px)`] },
      { duration: 560, easing: "cubic-bezier(0.7, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)" }
    ),
    () => {}
  );
}

/** Centre of the clicked control: also right for keyboard clicks, which have no pointer position. */
export function clickPoint(e: React.MouseEvent<HTMLElement>) {
  if (e.detail > 0) return { x: e.clientX, y: e.clientY };
  const r = e.currentTarget.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
