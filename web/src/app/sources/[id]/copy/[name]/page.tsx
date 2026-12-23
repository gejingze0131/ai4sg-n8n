import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/auth/session";
import { getSource } from "@/lib/queries/sources";
import { openUrl } from "@/lib/links";
import { FILE_KIND, fmtNum } from "@/lib/vocab";
import { pipeline } from "@/pipeline";

export const metadata: Metadata = { title: "Stored copy" };

type Block = { k: "h2" | "h3" | "p" | "li" | "tr"; t: string };

// The reading view of a stored copy: its text as headings and paragraphs. A saved web page often shows nothing without its
// scripts (which must not run here), and the full text of a paper is XML: neither can be read as the file itself.
export default async function StoredCopy({ params }: { params: Promise<{ id: string; name: string }> }) {
  const { id: rawId, name: rawName } = await params;
  const id = Number(rawId), name = decodeURIComponent(rawName);
  if (!Number.isInteger(id) || id <= 0 || !/^[\w.-]+$/.test(name)) notFound();
  const v = await requireRole("expert", `/sources/${id}/copy/${encodeURIComponent(name)}`);
  const file = `/api/sources/${id}/files/${encodeURIComponent(name)}`;
  if (/\.pdf$/i.test(name)) redirect(file);
  const data = await getSource(id, v);
  const f = (Array.isArray(data?.source.files) ? data!.source.files : []).find((x: any) => x.name === name);
  if (!data || !f) notFound();
  const r = data.source;
  const page = await pipeline.readPage(id, name).catch(() => null);
  const blocks: Block[] = page?.blocks ?? [];
  const size = blocks.reduce((n, b) => n + b.t.length, 0);
  const groups = group(blocks[0]?.t === page?.title ? blocks.slice(1) : blocks);
  return (
    <article className="max-w-[820px] mx-auto">
      <Link href={`/sources/${id}`} className="text-[14px]">← S{id} · {r.headline}</Link>
      <h1 className="page-title orig mt-2" lang={r.language}>{page?.title || r.title_original || r.headline}</h1>
      <div className="note mt-1.5">{FILE_KIND[f.kind] ?? f.kind}{f.original_name ? ` · ${f.original_name}` : ""} · stored copy, reading view{size ? ` · ${fmtNum(size)} characters` : ""}</div>
      <div className="flex flex-wrap gap-2 mt-3">
        <a className="btn" href={openUrl(f.kind === "upload" ? r.url : f.final_url || f.url || r.url)} target="_blank" rel="noopener noreferrer">Original address ↗</a>
        {/\.html?$/i.test(name) && <a className="btn" href={file} target="_blank" rel="noopener" title="The saved page as it is. Scripts are switched off, so parts can be missing.">Saved page layout ↗</a>}
        <a className="btn" href={`${file}?download=1`}>Download file</a>
      </div>
      {size < 200 && <div className="banner banner-warn">{size ? "This copy holds almost no text of its own." : "The text of this copy could not be read."} Try the saved page layout, or the original address.</div>}
      <div className="reader orig mt-5" lang={r.language}>
        {groups.map((g, i) =>
          g.k === "h2" ? <h2 key={i}>{g.items[0]}</h2> : g.k === "h3" ? <h3 key={i}>{g.items[0]}</h3>
            : g.k === "li" ? <ul key={i}>{g.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
              : g.k === "tr" ? <div key={i} className="tbl-wrap"><table className="qt"><tbody>{g.items.map((t, j) => <tr key={j}>{t.split(" | ").map((c, k) => <td key={k}>{c}</td>)}</tr>)}</tbody></table></div>
                : <p key={i}>{g.items[0]}</p>)}
      </div>
    </article>
  );
}

// neighbouring list items and table rows belong together
function group(blocks: Block[]) {
  const out: { k: Block["k"]; items: string[] }[] = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (last && last.k === b.k && (b.k === "li" || b.k === "tr")) last.items.push(b.t); else out.push({ k: b.k, items: [b.t] });
  }
  return out;
}
