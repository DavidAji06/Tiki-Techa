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
        throw new Error("Invalid username or password");
      }

      const data = await response.json();
      login(data.token);
      router.push("/squad");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <h1 className="font-display text-3xl font-bold tracking-wide text-chalk">Login</h1>
      <p className="mt-2 font-mono text-sm text-chalk-dim">Access your squad and transfer market.</p>
      {sessionExpired && (
        <p className="mt-4 font-mono text-sm text-card-red">Your session has expired. Please log in again.</p>
      )}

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
            className="w-full"
          />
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
            className="w-full"
          />
        </div>

        {error && <p className="font-mono text-sm text-card-red">{error}</p>}

        <button type="submit" disabled={loading} className="mt-2 w-full">
          {loading ? "Logging in..." : "Login"}
        </button>
      </form>
      <p className="mt-6 font-mono text-sm text-chalk-dim">
        New here? <Link href="/register" className="text-pulse underline">Create an account</Link>
      </p>
    </div>
  );
}