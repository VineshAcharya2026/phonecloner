"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";

const CATEGORIES = [
  { key: "contacts", label: "Contacts", note: "VCF export/import with duplicate detection on destination." },
  { key: "photos", label: "Photos", note: "Pick files/albums; thumbnails and size shown before transfer." },
  { key: "videos", label: "Videos", note: "Secure file transfer preserving filenames where possible." },
  { key: "documents", label: "Documents", note: "PDF, DOCX, XLSX and common formats." },
  { key: "audio", label: "Audio", note: "User-selected audio files only." },
  { key: "sms", label: "SMS", note: "Android companion required; subject to platform restrictions." },
  { key: "call_history", label: "Call history", note: "Android companion required where eligible." },
];

export default function SelectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(["contacts", "photos"]);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");

  function toggle(key: string) {
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  async function continueTransfer() {
    try {
      await api(`/migrations/${id}/categories`, {
        method: "POST",
        body: JSON.stringify({ categories: selected }),
      });
      const totalBytes = files.reduce((s, f) => s + f.size, 0);
      sessionStorage.setItem(
        `pc_files_${id}`,
        JSON.stringify(files.map((f) => ({ name: f.name, size: f.size, type: f.type }))),
      );
      await api(`/migrations/${id}/start`, {
        method: "POST",
        body: JSON.stringify({
          totals: {
            filesTotal: files.length || selected.length,
            bytesTotal: totalBytes,
            categories: selected,
          },
        }),
      });
      router.push(`/connect/${id}/transfer`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start transfer");
    }
  }

  return (
    <Shell>
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-electric">Step 4 · Data selection</p>
      <h1 className="mt-2 font-display text-3xl font-bold text-navy-900">Choose what to move</h1>

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => toggle(c.key)}
            className={`pc-card p-5 text-left transition ${selected.includes(c.key) ? "ring-2 ring-electric" : ""}`}
          >
            <div className="font-display text-lg font-semibold text-navy-900">{c.label}</div>
            <p className="mt-2 text-sm text-navy-800/65">{c.note}</p>
          </button>
        ))}
      </div>

      <div className="pc-card mt-6 p-6">
        <h2 className="font-display text-lg font-semibold text-navy-900">Browser file picker</h2>
        <p className="mt-2 text-sm text-navy-800/65">
          For photos, videos, documents, and audio in this web session, select files explicitly. Contacts can also be provided as a .vcf from the companion app.
        </p>
        <input
          className="mt-4 block w-full text-sm"
          type="file"
          multiple
          onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
        />
        <p className="mt-3 text-sm text-navy-800/60">
          {files.length} files · {(files.reduce((s, f) => s + f.size, 0) / (1024 * 1024)).toFixed(2)} MB
        </p>
      </div>

      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}
      <button className="pc-btn mt-6" onClick={continueTransfer}>Start secure transfer</button>
    </Shell>
  );
}
