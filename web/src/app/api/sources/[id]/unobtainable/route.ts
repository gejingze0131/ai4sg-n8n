import { w } from "@/db/client";
import { HttpError, route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { unobtainableBody, type UnobtainableBody } from "@/lib/validators";

// A reviewer looked for a document that could not be downloaded and found no copy anywhere (on = false takes it back).
export const POST = route<{ id: string }, UnobtainableBody>({ role: "expert", body: unobtainableBody }, async ({ params, body, viewer, ip }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Bad source id.");
  const [row] = await w<{ unobtainable: unknown }>(`SELECT * FROM ai4sg_mark_unobtainable($1, $2, $3, $4)`, [id, body.on, viewer!.name, body.note]);
  await audit(viewer, { action: body.on ? "source.unobtainable" : "source.obtainable", targetType: "source", targetId: id, after: body.on ? { note: body.note } : undefined, ip });
  return { ok: true, unobtainable: row?.unobtainable ?? null };
});
