#!/usr/bin/env python3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def w(rel: str, content: str) -> None:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.lstrip("\n"), encoding="utf-8")
    print("wrote", rel)


w(
    "frontend/src/components/Shell.tsx",
    r'''
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clearSession, getStoredUser, type AuthUser } from "@/lib/api";

export function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    const u = getStoredUser();
    if (!u || !localStorage.getItem("pc_access_token")) {
      router.replace("/login");
      return;
    }
    setUser(u);
  }, [router]);

  if (!user) {
    return <div className="flex min-h-screen items-center justify-center text-navy-800/60">Loading…</div>;
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-navy-900/5 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="font-display text-lg font-bold text-navy-900">PHONE CLONER</Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/connect" className="text-navy-800/70 hover:text-electric">Migrate</Link>
            <Link href="/history" className="text-navy-800/70 hover:text-electric">History</Link>
            <Link href="/settings" className="text-navy-800/70 hover:text-electric">Settings</Link>
            <button
              className="pc-btn-ghost"
              onClick={() => {
                clearSession();
                router.push("/login");
              }}
            >
              Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
''',
)

w(
    "frontend/src/app/login/page.tsx",
    r'''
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
''',
)

w(
    "frontend/src/app/register/page.tsx",
    r'''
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
''',
)

w(
    "frontend/src/app/connect/page.tsx",
    r'''
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

export default function ConnectPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function start() {
    setLoading(true);
    setError("");
    try {
      const session = await api<{ id: string }>("/migrations", { method: "POST" });
      router.push(`/connect/${session.id}/pair`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start migration");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Shell>
      <div className="pc-card p-8 md:p-12">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-electric">Step 1 · Device registration</p>
        <h1 className="mt-3 font-display text-3xl font-bold text-navy-900">Connect your phones</h1>
        <p className="mt-3 max-w-2xl text-navy-800/70">
          Create a migration session, pair your old phone as the source, then invite your new phone with a QR code or secure link.
          SMS and call history require the Android companion app where the browser cannot access them.
        </p>
        <button className="pc-btn mt-8" disabled={loading} onClick={start}>
          {loading ? "Creating session…" : "Create migration session"}
        </button>
        {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
      </div>
    </Shell>
  );
}
''',
)

w(
    "frontend/src/app/connect/[id]/pair/page.tsx",
    r'''
"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

type Session = {
  id: string;
  status: string;
  sourceDeviceId: string | null;
  destinationDeviceId: string | null;
  devices: Array<{ id: string; role: string; device_name: string; status: string }>;
};

export default function PairPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [sourceCode, setSourceCode] = useState<string | null>(null);
  const [join, setJoin] = useState<{ token: string; qrPayload: string; expiresAt: string } | null>(null);
  const [message, setMessage] = useState("");

  async function refresh() {
    const s = await api<Session>(`/migrations/${id}`);
    setSession(s);
  }

  useEffect(() => {
    refresh().catch((e) => setMessage(e.message));
    const t = setInterval(() => refresh().catch(() => undefined), 3000);
    return () => clearInterval(t);
  }, [id]);

  async function makeSourceCode() {
    const res = await api<{ pairingCode: string }>(`/migrations/${id}/source-code`, { method: "POST" });
    setSourceCode(res.pairingCode);
    setMessage("Enter this code in the Phone Cloner Android app on the OLD phone.");
  }

  async function makeJoin() {
    const res = await api<{ token: string; qrPayload: string; expiresAt: string }>(
      `/migrations/${id}/join-token`,
      { method: "POST" },
    );
    setJoin(res);
  }

  const ready = Boolean(session?.sourceDeviceId && session?.destinationDeviceId);

  return (
    <Shell>
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-electric">Step 2 · Secure pairing</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-navy-900">Pair source & destination</h1>
        </div>
        <button className="pc-btn" disabled={!ready} onClick={() => router.push(`/connect/${id}/permissions`)}>
          Continue to permissions
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="pc-card p-6">
          <h2 className="font-display text-lg font-semibold text-navy-900">Old phone (source)</h2>
          <p className="mt-2 text-sm text-navy-800/65">Generate a short-lived code. The Android companion exchanges it for a device token — no IMEI in the URL.</p>
          <button className="pc-btn mt-4" onClick={() => makeSourceCode().catch((e) => setMessage(e.message))}>Generate source code</button>
          {sourceCode ? <div className="mt-4 font-mono text-4xl tracking-[0.25em] text-electric">{sourceCode}</div> : null}
        </section>

        <section className="pc-card p-6">
          <h2 className="font-display text-lg font-semibold text-navy-900">New phone (destination)</h2>
          <p className="mt-2 text-sm text-navy-800/65">Create a QR / join link for the destination device.</p>
          <button className="pc-btn mt-4" onClick={() => makeJoin().catch((e) => setMessage(e.message))}>Generate join link</button>
          {join ? (
            <div className="mt-4 break-all rounded-xl bg-electric-soft p-4 text-sm text-navy-900">
              <div className="font-semibold">Scan or open:</div>
              <div className="mt-2">{join.qrPayload}</div>
              <div className="mt-2 text-xs text-navy-800/50">Expires {new Date(join.expiresAt).toLocaleString()}</div>
            </div>
          ) : null}
        </section>
      </div>

      <section className="pc-card mt-4 p-6">
        <h2 className="font-display text-lg font-semibold text-navy-900">Connected devices</h2>
        <div className="mt-3 space-y-2">
          {(session?.devices ?? []).map((d) => (
            <div key={d.id} className="flex justify-between rounded-xl border border-navy-900/5 px-4 py-3 text-sm">
              <span>{d.device_name} · {d.role}</span>
              <span className="text-electric">{d.status}</span>
            </div>
          ))}
          {!session?.devices?.length ? <p className="text-sm text-navy-800/50">Waiting for devices…</p> : null}
        </div>
        {message ? <p className="mt-4 text-sm text-navy-800/70">{message}</p> : null}
      </section>
    </Shell>
  );
}
''',
)

w(
    "frontend/src/app/connect/join/page.tsx",
    r'''
"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";

function JoinInner() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [deviceName, setDeviceName] = useState("New Android Phone");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await api<{ sessionId: string; deviceToken: string; role: string; deviceId: string }>(
        "/devices/register",
        {
          method: "POST",
          auth: false,
          body: JSON.stringify({
            token,
            deviceName,
            preferredRole: "destination",
            osVersion: navigator.userAgent,
            appVersion: "web-1.0.0",
          }),
        },
      );
      localStorage.setItem("pc_device_token", res.deviceToken);
      localStorage.setItem("pc_device_id", res.deviceId);
      localStorage.setItem("pc_device_role", res.role);
      router.push(`/connect/${res.sessionId}/pair`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pairing failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <form onSubmit={onSubmit} className="pc-card w-full max-w-md space-y-4 p-8">
        <h1 className="font-display text-2xl font-bold text-navy-900">Join migration</h1>
        <p className="text-sm text-navy-800/65">You are pairing as the destination device using a short-lived token.</p>
        <input className="pc-input" value={deviceName} onChange={(e) => setDeviceName(e.target.value)} required />
        <input className="pc-input" value={token} readOnly />
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <button className="pc-btn w-full" disabled={loading || !token}>{loading ? "Pairing…" : "Confirm pairing"}</button>
      </form>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense fallback={<div className="p-8">Loading…</div>}>
      <JoinInner />
    </Suspense>
  );
}
''',
)

print("auth/connect pages written")
