"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const ACCEPT = ".pdf,.html,.htm,.mhtml,.mht,.webarchive,.docx,.txt,application/pdf,text/html,text/plain";
const MAX_MB = 100;
const fmt = (n: number) => new Intl.NumberFormat("en").format(n);
const DONE: Record<string, [string, boolean]> = {
  analysed: ["Analysis finished: the result is on this page.", false],
  judged_out: ["Analysis finished: judged not AI4SG.", false],
  extraction_failed: ["The analysis could not produce a structured result.", true],
};

// A reviewer found the document that could not be downloaded (or a better copy than the abstract) and uploads it here.
export function UploadDocument({ sourceId, failed, hasUpload }: { sourceId: number; failed: boolean; hasUpload: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [part, setPart] = useState<"main" | "extra">("main");
  const [busy, setBusy] = useState(false);
  const [watch, setWatch] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [open, setOpen] = useState(failed);   // a source with text: the form only on request

  const send = async (analyse: boolean) => {
    if (!file) return;
    if (file.size > MAX_MB * 1024 * 1024) { setMsg({ text: `The file is larger than ${MAX_MB} MB.`, bad: true }); return; }
    setBusy(true);
    setMsg({ text: "Uploading and reading the file…" });
    const res = await fetch(`/api/sources/${sourceId}/upload?part=${part}&analyse=${analyse ? 1 : 0}`, {
      method: "POST", body: file, headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) },
    }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok || !out?.ok) { setMsg({ text: out?.error ?? "The upload failed (network error).", bad: true }); return; }
    let text = `Stored: ${fmt(out.text_chars)} characters of text read from ${file.name}; the source now has ${out.text_level === "full" ? "its full text" : "abstract-length text"}.`;
    if (analyse && out.job_id) text += " Sent to the in-depth analysis (about a minute): this page updates when it is done.";
    else if (analyse) text += ` The analysis could not start (${out.analyse_error}); send it from the queue later.`;
    else text += " The next run of its domain screens it, or send it to the analysis from the queue.";
    setMsg({ text, bad: analyse && !out.job_id });
    setWatch(analyse && !!out.job_id);
    setFile(null);
    if (input.current) input.current.value = "";
    router.refresh();
  };

  // follow the source itself until its analysis is there: an analysis job can report "done" while the analysis still runs
  useEffect(() => {
    if (!watch) return;
    let stop = false;
    let t: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const tick = async () => {
      const s = await fetch(`/api/sources/${sourceId}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (stop) return;
      const done = DONE[s?.source?.state];
      if (done) { setWatch(false); setMsg({ text: done[0], bad: done[1] }); router.refresh(); return; }
      if (Date.now() - started > 15 * 60000) { setWatch(false); setMsg({ text: "The analysis is taking longer than usual: reload the page later." }); return; }
      t = setTimeout(tick, 8000);
    };
    t = setTimeout(tick, 8000);
    return () => { stop = true; clearTimeout(t); };
  }, [watch, sourceId, router]);

  if (!open) return <div id="upload"><button className="btn" onClick={() => setOpen(true)}>Upload a better copy (for example the full text instead of the abstract)…</button></div>;
  return (
    <div className="card p-3.5" id="upload">
      <p className="text-[14.5px]">
        {failed ? "Found the document yourself? " : "Found a better copy, such as the full text instead of the abstract? "}
        Upload the PDF, or the web page saved from your browser (Chrome: Save page as… → Webpage, Single File; Safari: File → Save As… → Web Archive; or print it to PDF). Word (.docx) and text files work too, up to {MAX_MB} MB.
      </p>
      <p className="note mt-1">The file is kept with this source&apos;s other files and read by the analysis like a downloaded copy.</p>
      <div className="flex flex-wrap gap-2 items-center mt-2.5">
        <input ref={input} type="file" accept={ACCEPT} className="input max-w-full" aria-label="File to upload" disabled={busy || watch}
          onChange={(e) => { setFile(e.target.files?.[0] ?? null); setMsg(null); }} />
        <select className="select" aria-label="What the file is" value={part} onChange={(e) => setPart(e.target.value as "main" | "extra")} disabled={busy || watch}>
          <option value="main">{hasUpload ? "The document itself (replaces the earlier upload)" : "The document itself"}</option>
          <option value="extra">An appendix or related report (added)</option>
        </select>
        <button className="btn btn-primary" disabled={!file || busy || watch} onClick={() => send(true)}>Upload and analyse</button>
        <button className="btn" disabled={!file || busy || watch} onClick={() => send(false)}>Upload only</button>
      </div>
      {msg && <p role="status" className={`text-[14px] mt-2 ${msg.bad ? "text-bad" : ""}`}>{msg.text}</p>}
    </div>
  );
}
