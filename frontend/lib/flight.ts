const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.5, 0, 0.2, 1)";

/** Takes a copy of `from` as it looks now; calling the result flies that copy to `to`, or to the top of the screen if `to` is above it. */
export function prepareFlight(from: Element | null | undefined) {
  if (!from || still()) return () => {};
  const a = from.getBoundingClientRect();
  const ghost = from.cloneNode(true) as HTMLElement;
  return (to: Element | null) => {
    if (!to) return;
    const b = to.getBoundingClientRect();
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    Object.assign(ghost.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, margin: "0", zIndex: "60", pointerEvents: "none" });
    document.body.append(ghost);
    const x = b.left + b.width / 2 - (a.left + a.width / 2);
    const y = Math.max(-a.height, b.top + b.height / 2) - (a.top + a.height / 2);
    const end = `translate(${x}px, ${y}px) scale(${Math.min(1, b.height / a.height)})`;
    ghost.animate([{ transform: "none", opacity: 1 }, { transform: end, opacity: 1, offset: 0.85 }, { transform: end, opacity: 0 }], { duration: 750, easing: EASE })
      .finished.catch(() => {}).finally(() => ghost.remove());
  };
}

/** Drops an element out of the page before it is removed. */
export async function leave(el: Element | null) {
  if (!el || still()) return;
  await el.animate([{ transform: "none", opacity: 1 }, { transform: "translateY(24px) scale(0.9)", opacity: 0 }], { duration: 240, easing: "ease-in", fill: "forwards" }).finished.catch(() => {});
}
