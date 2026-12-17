"use client";

import Link from "next/link";
import { useState } from "react";
import { clearInvite, savedInvite } from "@/lib/privateLeagues";

/** Picks an invite link back up once its reader has an account and a full XI. */
export default function InviteNotice() {
  const [code, setCode] = useState(savedInvite);
  if (!code) return null;
  return (
    <section className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[10px] bg-raised px-5 py-4" aria-label="League invite">
      <p className="min-w-0 flex-1 basis-72 font-display text-2xl font-bold leading-tight">You&apos;ve been invited to a private league.</p>
      <Link href={`/join/${code}`} className="btn btn-small">See the invite</Link>
      <button onClick={() => { clearInvite(); setCode(null); }} className="btn btn-quiet btn-small">Dismiss</button>
    </section>
  );
}
