import { HttpError, route } from "@/lib/api";
import { releaseJob } from "@/lib/jobs";

const UUID = /^[0-9a-f-]{36}$/i;

// for a job whose pipeline work has died (n8n restarted, a crash): it would otherwise block new runs until it times out
export const POST = route<{ id: string }>({ role: "admin" }, async ({ params, viewer, ip }) => {
  if (!UUID.test(params.id)) throw new HttpError(404, "Job not found.");
  const job = await releaseJob(params.id, viewer!, ip);
  return { ok: true, id: job.id, status: job.status };
});
