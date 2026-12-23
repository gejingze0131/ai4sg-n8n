import { w } from "@/db/client";
import { HttpError, route } from "@/lib/api";
import { audit } from "@/lib/audit";
import { domainsBody, type DomainsBody } from "@/lib/validators";

// An expert corrects the sectors a source belongs to. Later screens leave them alone.
export const POST = route<{ id: string }, DomainsBody>({ role: "expert", body: domainsBody }, async ({ params, body, viewer, ip }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Bad source id.");
  const [row] = await w<{ domain_tags: string[]; before: string[] }>(`SELECT * FROM ai4sg_set_domains($1, $2, $3)`, [id, [...new Set(body.domains)], viewer!.name]);
  await audit(viewer, { action: "source.domains", targetType: "source", targetId: id, before: { domains: row.before }, after: { domains: row.domain_tags }, ip });
  return { ok: true, domains: row.domain_tags };
});
