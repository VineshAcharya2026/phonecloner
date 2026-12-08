"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setSession } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("user@phonecloner.local");
  const [password, setPassword] = useState("ChangeMe!User1");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await api<{
        accessToken: string;
        refreshToken: string;
        user: { id: string; email: string; fullName: string };
      }>("/auth/login", {
        method: "POST",
        auth: false,
        body: JSON.stringify({ email, password }),
      });
      setSession(res.accessToken, res.refreshToken, res.user);
      router.push("/connect");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={onSubmit} className="pc-card w-full max-w-md space-y-4 p-8">
        <h1 className="font-display text-2xl font-bold text-navy-900">Sign in</h1>
        <input className="pc-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="pc-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <button className="pc-btn w-full" disabled={loading}>{loading ? "Signing in…" : "Continue"}</button>
        <p className="text-sm text-navy-800/60">No account? <Link className="text-electric" href="/register">Register</Link></p>
      </form>
    </div>
  );
}
