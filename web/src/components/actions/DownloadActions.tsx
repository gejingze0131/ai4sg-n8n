"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// For a source that could not be downloaded: try the download again (it is then analysed), or record that it cannot be found.

export function RetryDownload({ sourceId }: { sourceId: number }) {
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    const res = await fetch("/api/analyse", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source_ids: [sourceId] }) }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) { setMsg({ text: `Could not send (${out?.error ?? "network error"}).`, bad: true }); return; }
    setMsg({ text: "Sent: the library downloads it again and the analysis reads it, a few minutes in all. Reload this page later." });
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2 align-middle">
      {!msg || msg.bad ? <button className="btn" disabled={busy} onClick={send}>Retry download &amp; analyse</button> : null}
      {msg && <span role="status" className={msg.bad ? "text-bad" : ""}>{msg.text}</span>}
    </span>
  );
}

export function MarkUnobtainable({ sourceId, marked }: { sourceId: number; marked: boolean }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const send = async (on: boolean) => {
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/sources/${sourceId}/unobtainable`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on, note }) }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) { setErr(out?.error ?? "network error"); return; }
    router.refresh();
  };
  if (marked) return <button className="btn" disabled={busy} onClick={() => send(false)}>Undo: it may be obtainable after all</button>;
  return (
    <details className="mt-2.5">
      <summary>Looked for it everywhere and found no copy? Mark it as cannot be obtained</summary>
      <div className="flex flex-wrap gap-2 items-center mt-2">
        <input className="input flex-1 min-w-[220px]" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Where you looked (optional)" aria-label="Where you looked" />
        <button className="btn" disabled={busy} onClick={() => send(true)}>Mark as cannot be obtained</button>
      </div>
      {err && <p className="text-bad text-[14px] mt-1" role="alert">{err}</p>}
    </details>
  );
}
