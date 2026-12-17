import { Colours } from "@/lib/colours";

const EMBLEM: Record<Colours, React.ReactNode> = {
  // a passing triangle
  TEMPO: <><path d="M12 5.5 5 17.5h14L12 5.5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /><circle cx="12" cy="5.5" r="2.8" /><circle cx="5" cy="17.5" r="2.8" /><circle cx="19" cy="17.5" r="2.8" /></>,
  // a bolt
  RIOT: <path d="M14 1.5 4 14h6.5L9 22.5 20 9.5h-6.8L14 1.5Z" />,
  // a tower
  BASTION: <path d="M4 3h4v3h2V3h4v3h2V3h4v7l-2 2v9.5h-4V16a2 2 0 0 0-4 0v5.5H6V12l-2-2V3Z" />,
};

/** The emblem of one side, always in that side's own colour, whatever the page around it uses. */
export default function ColoursBadge({ colours, size = 28 }: { colours: Colours; size?: number }) {
  return (
    <span data-colours={colours} className="inline-grid shrink-0 place-items-center rounded-md bg-turf text-on-turf" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size * 0.66} height={size * 0.66} fill="currentColor">{EMBLEM[colours]}</svg>
    </span>
  );
}
