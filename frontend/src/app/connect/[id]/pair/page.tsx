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
