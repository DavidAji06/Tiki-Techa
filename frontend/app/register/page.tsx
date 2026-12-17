"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ColoursPicker from "@/components/ColoursPicker";
import Crest from "@/components/Crest";
import { useAuth } from "@/context/AuthContext";
import { apiUrl, errorText } from "@/lib/api";
import { COLOURS, Colours } from "@/lib/colours";

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [colours, setColours] = useState<Colours | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { login } = useAuth();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch(apiUrl("/api/auth/register"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, colours }),
      });

      if (!response.ok) {
        throw new Error(await errorText(response, "Registration failed"));
      }

      // log straight in, so the user lands on their squad instead of a second form
      const loginResponse = await fetch(apiUrl("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!loginResponse.ok) {
        router.push("/login");
        return;
      }
      login((await loginResponse.json()).token);
      router.push("/");
    } catch (err) {
      setError(err instanceof TypeError ? "The game server isn't answering. Try again in a moment." : (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-16" data-colours={colours ?? undefined}>
      <h1>Start a club</h1>
      <p className="mt-3 text-dim">Pick a username. Other managers will see it, and your crest is made from it.</p>
      <form onSubmit={handleSubmit} className="mt-8 grid gap-5">
        <div className="flex items-center gap-4" aria-hidden="true"><Crest name={username || "new club"} size={88} colours={colours} /><span className="min-w-0 truncate font-display text-4xl font-extrabold">{username || "Your name"}</span></div>
        <div>
          <label htmlFor="username" className="mb-1 block font-semibold">Username</label>
          <input id="username" className="field" type="text" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={30} pattern="[A-Za-z0-9_.\-]+" />
          <p className="mt-1 text-sm text-dim">3 to 30 characters: letters, numbers, dots, dashes and underscores.</p>
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block font-semibold">Password</label>
          <input id="password" className="field" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          <p className="mt-1 text-sm text-dim">At least 8 characters.</p>
        </div>
        <div>
          <h2>Pick your colours</h2>
          <p className="mb-3 mt-1 text-dim">They decide how your game looks and which league you play in. None is stronger than the others.</p>
          <ColoursPicker value={colours} onChange={setColours} />
        </div>
        {error && <p role="alert" className="text-down">{error}</p>}
        <button type="submit" className="btn" disabled={loading}>{loading ? "Creating your club" : colours ? `Join ${COLOURS[colours].name}` : "Create account"}</button>
      </form>
      <p className="mt-6 text-dim">Already have a club? <Link href="/login" className="link">Log in</Link></p>
    </div>
  );
}
