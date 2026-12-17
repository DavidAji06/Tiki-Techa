"use client";

import { createContext, ReactNode, useCallback, useContext, useRef, useState } from "react";
import { flushSync } from "react-dom";

interface Scene { x: number; y: number; open: boolean; leaving: boolean; content: ReactNode }
type Reveal = (at: { x: number; y: number }, content: ReactNode, work: () => Promise<void>) => Promise<void>;

const RevealContext = createContext<Reveal | undefined>(undefined);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Click path reveal. Uncovers `content` in a circle growing from the click and keeps it up while `work`
 * runs (wait for an answer, load, navigate), then clears to show the page behind it.
 */
export function RevealProvider({ children }: { children: ReactNode }) {
  const [scene, setScene] = useState<Scene | null>(null);
  const busy = useRef(false);

  const reveal = useCallback<Reveal>(async (at, content, work) => {
    if (busy.current) return;
    busy.current = true;
    const opener = document.activeElement as HTMLElement | null;
    const base = { ...at, content, leaving: false };
    try {
      flushSync(() => setScene({ ...base, open: false }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      setScene({ ...base, open: true });
      await work();
      await wait(120);
      setScene({ ...base, open: true, leaving: true });
      await wait(320);
    } finally {
      flushSync(() => setScene(null));
      busy.current = false;
      // a moment later: the button stays disabled until whoever called this has finished
      setTimeout(() => { if (opener?.isConnected) opener.focus({ preventScroll: true }); }, 50);
    }
  }, []);

  return (
    <RevealContext.Provider value={reveal}>
      <div className="contents" inert={scene !== null}>{children}</div>
      {scene && (
        // two circles: a lime edge runs ahead of the scene
        <div className="reveal fixed inset-0 z-50 bg-turf" data-open={scene.open} data-leaving={scene.leaving} role="dialog" aria-modal="true" aria-label="Before the match"
          style={{ "--rx": `${scene.x}px`, "--ry": `${scene.y}px` } as React.CSSProperties}>
          <div className="reveal size-full overflow-y-auto overscroll-contain bg-ground text-ink" style={{ transitionDelay: "50ms" }} data-open={scene.open}>{scene.content}</div>
        </div>
      )}
    </RevealContext.Provider>
  );
}

export function useReveal() {
  const reveal = useContext(RevealContext);
  if (!reveal) throw new Error("useReveal must be used within RevealProvider");
  return reveal;
}
