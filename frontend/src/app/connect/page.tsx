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
