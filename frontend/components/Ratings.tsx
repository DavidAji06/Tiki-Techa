import { SquadSummary } from "@/types/squad";

/** Both sides' ratings on one scale, so it's clear at a glance who is stronger where. */
export default function Ratings({ mine, theirs }: { mine: SquadSummary; theirs: SquadSummary }) {
  const top = Math.max(mine.attackRating, theirs.attackRating, mine.defenseRating, theirs.defenseRating, 1);
  return (
    <table className="w-full">
      <thead><tr className="text-left text-sm text-dim"><th className="pb-2 font-medium">Rating</th><th className="w-2/5 pb-2 font-medium">Them</th><th className="w-2/5 pb-2 font-medium">You</th></tr></thead>
      <tbody>
        {([["Attack", theirs.attackRating, mine.attackRating], ["Defence", theirs.defenseRating, mine.defenseRating]] as const).map(([label, them, me]) => (
          <tr key={label} className="border-t border-line">
            <th className="py-3 pr-4 text-left font-semibold">{label}</th>
            {[them, me].map((value, i) => (
              <td key={i} className="py-3 pr-4">
                <span className="flex items-center gap-3">
                  <span className="w-12 font-display text-2xl font-bold">{value.toFixed(1)}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-raised" aria-hidden="true"><span className={`block h-full ${i ? "bg-turf" : "bg-dim"}`} style={{ width: `${Math.max(0, (value / top) * 100)}%` }} /></span>
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
