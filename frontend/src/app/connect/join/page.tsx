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
