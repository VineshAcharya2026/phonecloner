"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setSession } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });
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
      }>("/auth/register", {
        method: "POST",
        auth: false,
        body: JSON.stringify(form),
      });
      setSession(res.accessToken, res.refreshToken, res.user);
      router.push("/connect");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={onSubmit} className="pc-card w-full max-w-md space-y-4 p-8">
        <h1 className="font-display text-2xl font-bold text-navy-900">Create account</h1>
        <input className="pc-input" placeholder="Full name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
        <input className="pc-input" type="email" placeholder="Email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className="pc-input" type="password" placeholder="Password (min 10)" minLength={10} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <button className="pc-btn w-full" disabled={loading}>{loading ? "Creating…" : "Create account"}</button>
        <p className="text-sm text-navy-800/60">Have an account? <Link className="text-electric" href="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
