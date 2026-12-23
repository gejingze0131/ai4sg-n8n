"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DOMAIN_ORDER, DOMAIN_TAGS } from "@/lib/vocab";

// Experts correct the sectors of a source: it then appears under these sectors everywhere, its project too.
export function SectorEditor({ sourceId, tags }: { sourceId: number; tags: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string[]>(tags.filter((t) => DOMAIN_ORDER.includes(t)));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setMsg("");
    const res = await fetch(`/api/sources/${sourceId}/domains`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domains: sel }) }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) { setMsg(out?.error ?? "network error"); return; }
    setOpen(false);
    router.refresh();
  };
  if (!open) return <button className="chip hover:bg-accent-soft cursor-pointer" onClick={() => setOpen(true)}>✎ Wrong sector?</button>;
  return (
    <div className="card p-3 basis-full" role="group" aria-label="Sectors of this source">
      <div className="text-[14px] font-medium mb-1.5">Which sectors does this source belong to?</div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 items-center">
        {DOMAIN_ORDER.map((d) => (
          <label key={d} className="inline-flex items-center gap-1.5 text-[14px]">
            <input type="checkbox" checked={sel.includes(d)} onChange={(e) => setSel((s) => (e.target.checked ? [...s, d] : s.filter((x) => x !== d)))} />{DOMAIN_TAGS[d]}
          </label>
        ))}
        <button className="btn btn-primary" disabled={busy || !sel.length} onClick={save}>Save</button>
        <button className="btn" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {msg && <p className="text-bad text-[14px] mt-1.5" role="alert">{msg}</p>}
    </div>
  );
}
