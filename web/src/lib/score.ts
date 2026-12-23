// Why a relevance criterion gave no points, in plain words. The points themselves come from the pipeline (n8n C2, "Verify
// Evidence", after section 9 of the Extraction Skill); this only reads the same fields to say what was missing.
const FINE = ["admin1", "admin2", "city", "site"];
const has = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "";
const QUOTE = "it is filled in, but none of its quotes was found word for word in the source";

export function whyNoPoints(key: string, f: any): string {
  const t = f?.technology ?? {}, p = f?.project ?? {}, places: any[] = f?.location?.places ?? [];
  if (key === "technology") return !has(t.category) || t.category === "unspecified" ? "the source does not say what kind of AI it is" : !has(t.specific) ? "the source does not say what the AI does" : QUOTE;
  if (key === "purpose") return !has(p.domain) || p.domain === "other" ? "no social purpose is stated" : !has(p.target_beneficiaries) ? "the source does not say who benefits" : QUOTE;
  if (key === "location") {
    if (places.some((x) => FINE.includes(x?.level))) return QUOTE;
    const names = [...new Set(places.map((x) => x?.name).filter(Boolean))];
    return `${names.length ? `only the country is named (${names.join(", ")})` : "no place is named"}; it takes a region, district, city or site`;
  }
  if (key === "implementation") return !has(p.implementing_org) ? "the source does not say who runs it" : !["pilot", "scaled", "discontinued"].includes(p.deployment_stage) ? "it is not described as a pilot, a scaled or a discontinued deployment" : QUOTE;
  if (key === "quantified") return "no cost, reach, benefit or outcome figure backed by a quote found in the source";
  return "";
}
