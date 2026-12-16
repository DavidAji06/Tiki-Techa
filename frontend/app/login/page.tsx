"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { apiUrl } from "@/lib/api";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const { login, sessionExpired } = useAuth();
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch(apiUrl("/api/auth/login"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        throw new Error("That username and password don't match. Check both and try again.");
      }

      const data = await response.json();
      login(data.token);
      router.push("/");
    } catch (err) {
      setError(err instanceof TypeError ? "The game server isn't answering. Try again in a moment." : (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <h1>Log in</h1>
      <p className="mt-3 text-dim">Back to your squad and your fixtures.</p>
      {sessionExpired && <p role="alert" className="mt-4 text-level">You were logged out because your session ended. Log in again to carry on.</p>}
      <form onSubmit={handleSubmit} className="mt-8 grid gap-5">
        <div>
          <label htmlFor="username" className="mb-1 block font-semibold">Username</label>
          <input id="username" className="field" type="text" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block font-semibold">Password</label>
          <input id="password" className="field" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {error && <p role="alert" className="text-down">{error}</p>}
        <button type="submit" className="btn" disabled={loading}>{loading ? "Logging in" : "Log in"}</button>
      </form>
      <p className="mt-6 text-dim">New here? <Link href="/register" className="link">Create an account</Link></p>
    </div>
  );
}
