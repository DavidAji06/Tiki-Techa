"use client";

import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";

/**
 * Cards on the outside of a turning cylinder. Drag to spin it: it keeps its momentum, slows down and
 * settles on a card. The arrow buttons and arrow keys turn it one card at a time.
 */
export default function CylinderCarousel<T>({ items, itemKey, label, width = 200, height = 270, render }: {
  items: T[]; itemKey: (item: T) => React.Key; label: string; width?: number; height?: number; render: (item: T, front: boolean) => ReactNode;
}) {
  const ring = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  const speed = useRef(0);
  const target = useRef<number | null>(0);
  const frame = useRef(0);
  const [front, setFront] = useState(0);
  const step = 360 / items.length;
  const radius = Math.round(width / 2 / Math.tan(Math.PI / items.length)) + 14;

  const paint = useCallback(() => {
    const el = ring.current;
    if (!el) return;
    el.style.transform = `translateZ(${-radius}px) rotateY(${angle.current}deg)`;
    [...el.children].forEach((card, i) => {
      const facing = Math.cos(((i * step + angle.current) * Math.PI) / 180);
      const c = card as HTMLElement;
      c.style.opacity = String(Math.max(0, Math.min(1, facing * 1.5 - 0.25)));
      c.style.visibility = facing < 0.15 ? "hidden" : "visible";
    });
    setFront(((Math.round(-angle.current / step) % items.length) + items.length) % items.length);
  }, [items.length, radius, step]);

  const run = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      if (target.current === null) {
        // coasting: friction first, then settle on the nearest card
        speed.current *= Math.exp(-2.2 * dt);
        angle.current += speed.current * dt;
        if (Math.abs(speed.current) < step * 0.9) target.current = Math.round((angle.current + speed.current * 0.2) / step) * step;
      } else {
        speed.current += ((target.current - angle.current) * 90 - speed.current * 17) * dt;
        angle.current += speed.current * dt;
      }
      const done = target.current !== null && (still || (Math.abs(target.current - angle.current) < 0.05 && Math.abs(speed.current) < 0.5));
      if (done && target.current !== null) { angle.current = target.current; speed.current = 0; }
      paint();
      if (!done) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [paint, step]);

  useEffect(() => {
    target.current = Math.round(angle.current / step) * step;
    run();
    return () => cancelAnimationFrame(frame.current);
  }, [run, step]);

  const turn = useCallback((by: number) => {
    target.current = Math.round((target.current ?? angle.current) / step) * step - by * step;
    run();
  }, [run, step]);

  const moved = useRef(false);
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    moved.current = false;
    if (e.button !== 0) return;
    cancelAnimationFrame(frame.current);
    const start = { x: e.clientX, angle: angle.current };
    let prev = { x: e.clientX, t: performance.now() };
    const perPx = 180 / (Math.PI * radius);
    const move = (ev: PointerEvent) => {
      if (!moved.current && Math.abs(ev.clientX - start.x) < 5) return;
      moved.current = true;
      angle.current = start.angle + (ev.clientX - start.x) * perPx;
      const now = performance.now();
      const dt = Math.max(8, now - prev.t) / 1000;
      speed.current = speed.current * 0.4 + ((ev.clientX - prev.x) * perPx / dt) * 0.6;
      prev = { x: ev.clientX, t: now };
      paint();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      // a pause before letting go means "stop here", not "throw"
      if (performance.now() - prev.t > 90) speed.current = 0;
      if (moved.current) target.current = null;
      run();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  return (
    <div role="group" aria-roledescription="carousel" aria-label={label} className="relative select-none"
      onKeyDown={(e) => { if (e.key === "ArrowLeft") turn(-1); if (e.key === "ArrowRight") turn(1); }}>
      <div className="cursor-grab overflow-hidden active:cursor-grabbing" style={{ perspective: 1500, height: height + 40, touchAction: "pan-y" }} onPointerDown={onPointerDown}
        onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); } }}>
        <div ref={ring} className="relative mx-auto mt-5" style={{ width, height, transformStyle: "preserve-3d", transform: `translateZ(${-radius}px)` }}>
          {items.map((item, i) => (
            <div key={itemKey(item)} className="absolute inset-0" onClick={() => { if (i !== front) turn(((i - front + items.length + items.length / 2) % items.length) - items.length / 2); }}
              style={{ transform: `rotateY(${i * step}deg) translateZ(${radius}px)`, backfaceVisibility: "hidden" }}>
              <div className="h-full" inert={i !== front}>{render(item, i === front)}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-center gap-4">
        <button className="btn btn-quiet btn-small" onClick={() => turn(-1)} aria-label="Previous card"><Icon name="left" size={14} /></button>
        <span className="min-w-16 text-center text-sm text-dim" aria-live="polite">{front + 1} of {items.length}</span>
        <button className="btn btn-quiet btn-small" onClick={() => turn(1)} aria-label="Next card"><Icon name="right" size={14} /></button>
      </div>
    </div>
  );
}
