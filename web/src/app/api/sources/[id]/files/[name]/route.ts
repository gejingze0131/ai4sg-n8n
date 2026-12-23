import { NextResponse } from "next/server";
import { q1 } from "@/db/client";
import { HttpError, route } from "@/lib/api";
import { pipeline } from "@/pipeline";

// Stored copies are pages from other sites. Served from this site's address they must not be able to run scripts here: everything
// except a PDF gets a sandbox, which puts it in an origin of its own. A web page also gets the address it came from as its base,
// so that its styles and pictures load. ?download=1 saves the file instead of showing it.
export const GET = route<{ id: string; name: string }>({ role: "expert" }, async ({ req, params }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0 || !/^[\w.-]+$/.test(params.name)) throw new HttpError(400, "Bad file name.");
  const download = req.nextUrl.searchParams.get("download") === "1";
  // raw XML is unreadable in a browser: a person who follows the link gets the reading view
  if (!download && /\.xml$/i.test(params.name) && /text\/html/.test(req.headers.get("accept") ?? "")) return new NextResponse(null, { status: 302, headers: { Location: `/sources/${id}/copy/${encodeURIComponent(params.name)}` } });
  const upstream = await pipeline.readFile(id, params.name).catch(() => null);
  if (!upstream?.ok || !upstream.body) throw new HttpError(404, "This file is not in the source library (not downloaded, or removed).");
  const type = upstream.headers.get("content-type") ?? "application/octet-stream";
  const headers: Record<string, string> = { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600", "Content-Disposition": `${download ? "attachment" : "inline"}; filename="source-${id}-${params.name}"` };
  if (!type.includes("application/pdf")) headers["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src * data:; style-src * 'unsafe-inline'; font-src * data:; upgrade-insecure-requests";
  if (download || !type.includes("text/html")) return new NextResponse(upstream.body, { headers });
  const src = await q1<{ url: string; files: { name?: string; url?: string; final_url?: string }[] | null }>(`SELECT url, files FROM api.source_detail WHERE id = $1`, [id]);
  const f = src?.files?.find?.((x) => x.name === params.name);
  return new NextResponse(withBase(Buffer.from(await upstream.arrayBuffer()), f?.final_url || f?.url || src?.url), { headers });
});

// <base href> goes first into <head>, in bytes: the page keeps its own encoding
function withBase(html: Buffer, url?: string) {
  if (!url || !/^https?:\/\//.test(url)) return new Uint8Array(html);
  const head = html.subarray(0, 20000).toString("latin1");
  if (/<base\s[^>]*href/i.test(head)) return new Uint8Array(html);
  const m = head.match(/<head(\s[^>]*)?>/i) ?? head.match(/<html(\s[^>]*)?>/i);
  const at = m ? m.index! + m[0].length : 0;
  const base = Buffer.from(`<base href="${url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}">`);
  return new Uint8Array(Buffer.concat([html.subarray(0, at), base, html.subarray(at)]));
}
