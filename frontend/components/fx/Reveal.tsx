"use client";

import { createContext, ReactNode, useCallback, useContext, useRef, useState } from "react";
import { flushSync } from "react-dom";

interface Scene { x: number; y: number; open: boolean; leaving: boolean; content: ReactNode }
type Reveal = (at: { x: number; y: number }, content: ReactNode, work: () => Promise<void>) => Promise<void>;

const RevealContext = createContext<Reveal | undefined>(undefined);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Click path reveal. Uncovers `content` in a circle growing from the click, runs `work` behind it
 * (load, navigate), then clears to show the new page. The wait is hidden inside the transition.
 */
export function RevealProvider({ children }: { children: ReactNode }) {
  const [scene, setScene] = useState<Scene | null>(null);
  const busy = useRef(false);

  const reveal = useCallback<Reveal>(async (at, content, work) => {
    if (busy.current) return;
    busy.current = true;
    const base = { ...at, content, leaving: false };
    try {
      flushSync(() => setScene({ ...base, open: false }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      setScene({ ...base, open: true });
      // long enough to read who is playing, however fast the server answers
      await Promise.all([work(), wait(1300)]);
      await wait(120);
      setScene({ ...base, open: true, leaving: true });
      await wait(320);
    } finally {
      setScene(null);
      busy.current = false;
    }
  }, []);

  return (
    <RevealContext.Provider value={reveal}>
      {children}
      {scene && (
        // two circles: a lime edge runs ahead of the pitch-green scene
        <div className="reveal fixed inset-0 z-50 bg-turf" data-open={scene.open} data-leaving={scene.leaving} role="status"
          style={{ "--rx": `${scene.x}px`, "--ry": `${scene.y}px` } as React.CSSProperties}>
          <div className="reveal grid size-full place-items-center bg-grass text-ink" style={{ transitionDelay: "50ms" }} data-open={scene.open}>{scene.content}</div>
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
