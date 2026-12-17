"use client";

import { useState } from "react";
import ColoursPicker from "@/components/ColoursPicker";
import { useAccount } from "@/context/AccountContext";
import { useClub } from "@/context/ClubContext";
import { COLOURS, Colours } from "@/lib/colours";

/** Picks or changes the logged-in manager's colours. */
export default function ChooseColours() {
  const { colours, choose } = useAccount();
  const { reload } = useClub();
  const [picked, setPicked] = useState<Colours | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const value = picked ?? colours ?? null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!value) return;
    setSaving(true);
    setError(null);
    try {
      await choose(value);
      setPicked(null);
      await reload(); // so the crest changes on every page
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={save} data-colours={value ?? undefined}>
      <ColoursPicker value={value} onChange={setPicked} />
      {error && <p role="alert" className="mt-4 text-down">{error}</p>}
      <button className="btn mt-5" disabled={saving || !value || value === colours}>{saving ? "Saving" : value === colours && value ? `You're ${COLOURS[value].name}` : value ? `Join ${COLOURS[value].name}` : "Pick one to join"}</button>
    </form>
  );
}
