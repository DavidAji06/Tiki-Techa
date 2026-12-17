"use client";

import ColoursBadge from "@/components/ColoursBadge";
import { COLOURS, COLOUR_KEYS, Colours } from "@/lib/colours";

/** The three sides to choose from, as one set of radio buttons. */
export default function ColoursPicker({ value, onChange }: { value: Colours | null; onChange: (colours: Colours) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">Pick your colours</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {COLOUR_KEYS.map((key) => (
          <label key={key} data-colours={key} className="colours-card relative flex cursor-pointer flex-col gap-3 p-4 max-sm:flex-row">
            <input type="radio" name="colours" required className="peer sr-only" value={key} checked={value === key} onChange={() => onChange(key)} />
            <ColoursBadge colours={key} size={56} />
            <span className="min-w-0">
              <span className="block font-display text-4xl font-extrabold leading-none text-turf">{COLOURS[key].name}</span>
              <span className="mt-2 block text-sm">{COLOURS[key].style}</span>
              <span className="mt-2 block text-sm font-semibold text-dim">&ldquo;{COLOURS[key].motto}&rdquo;</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
