import { kitFor } from "@/lib/kits";

/** A plain shirt in the player's club colours. */
export default function Shirt({ club, size = 44, className = "" }: { club: string; size?: number; className?: string }) {
  const [body, sleeve] = kitFor(club);
  return (
    <svg viewBox="0 0 48 44" width={size} height={(size * 44) / 48} className={`shrink-0 ${className}`} aria-hidden="true">
      <path d="M16 3 2 10l4 12 7-2V10l3-7Zm16 0 14 7-4 12-7-2V10l-3-7Z" fill={sleeve} />
      <path d="M16 3c1.5 4 4.5 6 8 6s6.5-2 8-6l4 3-1 14v21H13V20L12 6l4-3Z" fill={body} />
      <path d="M16 3 2 10l4 12 7-2v21h22V20l7 2 4-12-14-7c-1.5 4-4.5 6-8 6s-6.5-2-8-6Z" fill="none" stroke="#0c130f" strokeOpacity=".45" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
