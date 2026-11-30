import { q1, w } from "@/db/client";
import { HttpError, route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { requestAnalysis } from "@/lib/jobs";
import { MAX_UPLOAD_MB, uploadQuery, type UploadQuery } from "@/lib/validators";
import { pipeline } from "@/pipeline";

// A document a reviewer found by hand (the download failed, or only the abstract came): the raw file is the request body, its
// name is in X-File-Name. The library stores it with the source's other files and writes the source's text again; the source
// then counts as downloaded, and with ?analyse=1 it goes straight to the in-depth analysis.
export const POST = route<{ id: string }, unknown, UploadQuery>({ role: "expert", query: uploadQuery }, async ({ req, params, query, viewer, ip }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Bad source id.");
  const src = await q1<{ url: string; extraction_id: string | null }>(`SELECT url, extraction_id FROM api.source_cards WHERE id = $1`, [id]);
  if (!src) throw new HttpError(404, "Source not found.");
  if (src.extraction_id) throw new HttpError(409, "This source is analysed already: its result was read from the earlier text.");
  const busy = await w(`SELECT 1 FROM web.jobs j, jsonb_array_elements_text(j.params->'source_ids') x WHERE j.type = 'analyse' AND j.status IN ('queued', 'running') AND x = $1 LIMIT 1`, [String(id)]);
  if (busy.length) throw new HttpError(409, "This source is being analysed right now. Upload the file once the analysis has ended.");

  const cap = MAX_UPLOAD_MB * 1024 * 1024;
  if (Number(req.headers.get("content-length") || 0) > cap) throw new HttpError(413, `The file is larger than ${MAX_UPLOAD_MB} MB.`);
  const data = new Uint8Array(await req.arrayBuffer());
  if (!data.length) throw new HttpError(400, "The file is empty.");
  if (data.length > cap) throw new HttpError(413, `The file is larger than ${MAX_UPLOAD_MB} MB.`);
  let name = "";
  try { name = decodeURIComponent(req.headers.get("x-file-name") || ""); } catch { /* keep it empty */ }
  name = name.replace(/[\u0000-\u001f]/g, "").slice(0, 200) || "upload";

  const out = await pipeline.uploadFile(id, data, { name, part: query.part, by: viewer!.name, url: src.url }).catch((e) => { throw new HttpError(502, (e as Error).message); });
  if (!out.ok) throw new HttpError(422, out.error);
  const [row] = await w<{ status: string }>(`SELECT * FROM ai4sg_attach_files($1, $2, $3, $4)`, [id, JSON.stringify(out.files), out.text_chars, out.text_level]);
  await audit(viewer, { action: "source.upload", targetType: "source", targetId: id, ip,
    after: { file: out.added.name, original_name: name, part: query.part, bytes: data.length, text_chars: out.added.text_chars, analyse: query.analyse } });

  // the file is stored either way; if the analysis cannot start, the reviewer is told and can send it from the queue
  let job_id: string | null = null, analyse_error: string | undefined;
  if (query.analyse) {
    try { job_id = (await requestAnalysis([id], viewer!, ip)).job.id; } catch (e) { analyse_error = (e as Error).message; }
  }
  return { ok: true, file: out.added.name, text_chars: out.added.text_chars, source_text_chars: out.text_chars, text_level: out.text_level, status: row?.status, job_id, analyse_error };
});
