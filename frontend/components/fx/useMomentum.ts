"use client";

import { useCallback, useEffect, useRef } from "react";

interface Body { x: number; y: number; r: number; vx: number; vy: number; vr: number; held: boolean }

const STIFFNESS = 130;
const DAMPING = 9;
const REACH = 190; // how far a knock carries to neighbours, in px

/**
 * Object click momentum. Pressing an object knocks it away from the exact point that was hit, spins
 * it if the hit was off centre, and passes some of the knock to its neighbours; springs bring it home.
 * Objects can also be dragged and thrown. Positions are written straight to the DOM, not to state.
 */
export function useMomentum<K>(onDrop?: (dragged: K, target: K) => void) {
  const nodes = useRef(new Map<K, HTMLElement>());
  const bodies = useRef(new Map<K, Body>());
  const frame = useRef(0);
  const dragged = useRef(false);

  const body = useCallback((key: K) => {
    let b = bodies.current.get(key);
    if (!b) bodies.current.set(key, (b = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, held: false }));
    return b;
  }, []);

  const run = useCallback(() => {
    if (frame.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      let moving = false;
      for (const [key, b] of bodies.current) {
        const node = nodes.current.get(key);
        if (!node) { bodies.current.delete(key); continue; }
        if (!b.held) {
          b.vx += (-STIFFNESS * b.x - DAMPING * b.vx) * dt;
          b.vy += (-STIFFNESS * b.y - DAMPING * b.vy) * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
        }
        b.vr += (-STIFFNESS * b.r - DAMPING * b.vr) * dt;
        b.r += b.vr * dt;
        const rest = !b.held && Math.abs(b.x) + Math.abs(b.y) + Math.abs(b.r) < 0.15 && Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.vr) < 3;
        if (rest) {
          node.style.translate = "";
          node.style.rotate = "";
          bodies.current.delete(key);
        } else {
          node.style.translate = `${b.x}px ${b.y}px`;
          node.style.rotate = `${b.r}deg`;
          moving = true;
        }
      }
      frame.current = moving ? requestAnimationFrame(tick) : 0;
    };
    frame.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const register = useCallback((key: K) => (node: HTMLElement | null) => {
    if (node) nodes.current.set(key, node);
    else nodes.current.delete(key);
  }, []);

  const onPointerDown = useCallback((key: K) => (e: React.PointerEvent<HTMLElement>) => {
    dragged.current = false;
    if (e.button !== 0) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const node = e.currentTarget;
    const box = node.getBoundingClientRect();
    const hit = { x: e.clientX, y: e.clientY };
    const off = { x: box.left + box.width / 2 - hit.x, y: box.top + box.height / 2 - hit.y };

    const knock = () => {
      if (still) return;
      const me = body(key);
      const len = Math.hypot(off.x, off.y);
      // a dead-centre hit still needs a direction: away from the viewer reads as "up"
      const dir = len > 3 ? { x: off.x / len, y: off.y / len } : { x: 0, y: -1 };
      const power = 260 + Math.min(1, len / 36) * 280;
      me.vx += dir.x * power;
      me.vy += dir.y * power;
      me.vr += off.x * 9;
      for (const [other, el] of nodes.current) {
        if (other === key) continue;
        const r = el.getBoundingClientRect();
        const dx = r.left + r.width / 2 - hit.x;
        const dy = r.top + r.height / 2 - hit.y;
        const d = Math.hypot(dx, dy);
        if (d < 1 || d > REACH) continue;
        const share = 230 * (1 - d / REACH);
        const b = body(other);
        b.vx += (dx / d) * share;
        b.vy += (dy / d) * share;
      }
      run();
    };

    // touch keeps native scrolling: a tap still knocks, but only a mouse or pen can drag
    if (e.pointerType === "touch" || !onDrop) return knock();

    let prev = { x: hit.x, y: hit.y, t: performance.now() };
    let speed = { x: 0, y: 0 };
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - hit.x;
      const dy = ev.clientY - hit.y;
      if (!dragged.current && Math.hypot(dx, dy) < 6) return;
      dragged.current = true;
      node.style.zIndex = "20";
      node.style.pointerEvents = "none";
      const b = body(key);
      b.held = true;
      b.x = dx;
      b.y = dy;
      const now = performance.now();
      const dt = Math.max(8, now - prev.t) / 1000;
      speed = { x: (ev.clientX - prev.x) / dt, y: (ev.clientY - prev.y) / dt };
      b.vr += speed.x * 0.02;
      prev = { x: ev.clientX, y: ev.clientY, t: now };
      run();
    };
    const finish = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      if (!dragged.current) return knock();
      // cleared after the click event that may follow, so later keyboard clicks aren't ignored
      setTimeout(() => { dragged.current = false; });
      const under = document.elementFromPoint(ev.clientX, ev.clientY);
      node.style.zIndex = "";
      node.style.pointerEvents = "";
      const b = body(key);
      b.held = false;
      if (!still) {
        b.vx = Math.max(-1600, Math.min(1600, speed.x * 0.6));
        b.vy = Math.max(-1600, Math.min(1600, speed.y * 0.6));
      } else {
        b.x = b.y = 0;
      }
      run();
      if (ev.type === "pointerup") for (const [other, el] of nodes.current) if (other !== key && under && el.contains(under)) onDrop(key, other);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }, [body, run, onDrop]);

  /** True if the press that led to this click was really a drag, so the click should be ignored. */
  const wasDrag = useCallback(() => dragged.current, []);

  return { register, onPointerDown, wasDrag };
}
