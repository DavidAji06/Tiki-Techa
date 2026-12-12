"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { apiUrl } from "@/lib/api";

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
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
        body: JSON.stringify({ username, password }),
      });

      if (!response.ok) {
        const message = await response.text();
        throw new Error(message || "Registration failed");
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
      router.push("/squad");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <h1 className="font-display text-3xl font-bold tracking-wide text-chalk">Register</h1>
      <p className="mt-2 font-mono text-sm text-chalk-dim">Create an account to build a squad.</p>

      <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="username" className="font-mono text-xs uppercase tracking-wider text-chalk-dim">
            Username
          </label>
          <input
            id="username"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            minLength={3}
            maxLength={30}
            pattern="[A-Za-z0-9_.\-]+"
            className="w-full"
          />
          <span className="font-mono text-xs text-chalk-dim">3–30 characters: letters, digits, _ . -</span>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="password" className="font-mono text-xs uppercase tracking-wider text-chalk-dim">
            Password
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            className="w-full"
          />
          <span className="font-mono text-xs text-chalk-dim">At least 8 characters</span>
        </div>

        {error && <p className="font-mono text-sm text-card-red">{error}</p>}

        <button type="submit" disabled={loading} className="mt-2 w-full">
          {loading ? "Registering..." : "Register"}
        </button>
      </form>
      <p className="mt-6 font-mono text-sm text-chalk-dim">
        Already have an account? <Link href="/login" className="text-pulse underline">Log in</Link>
      </p>
    </div>
  );
}