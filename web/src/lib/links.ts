// The address a reader should open for a source. Europe PMC's PDF links (…/articles/PMC123?pdf=render) answer with a server
// error, so those papers open on PubMed Central, which has the same article.
export function openUrl(url: string): string {
  const pmc = String(url).match(/^https?:\/\/(?:www\.)?europepmc\.org\/articles\/(PMC\d+)/i);
  return pmc ? `https://pmc.ncbi.nlm.nih.gov/articles/${pmc[1].toUpperCase()}/` : url;
}

export type StoredFile = { name?: string; kind?: string; part?: string; superseded?: string; url?: string; final_url?: string; original_name?: string };
const RANK: Record<string, number> = { upload: 0, full_text: 1, main: 2, appendix: 3, related_report: 4, abstract: 5 };
// the stored copy to read first: an uploaded document, then the full text, then the page itself
export function bestCopy(files: StoredFile[]): StoredFile | undefined {
  const rank = (f: StoredFile) => (f.kind === "upload" && f.part === "extra" ? RANK.appendix : RANK[f.kind ?? ""] ?? 9);
  return files.filter((f) => f.name && !f.superseded).sort((a, b) => rank(a) - rank(b))[0];
}
// a PDF opens as it is; everything else (web pages, XML, Word, text) opens in the reading view
export const copyHref = (sourceId: number | string, name: string) =>
  /\.pdf$/i.test(name) ? `/api/sources/${sourceId}/files/${encodeURIComponent(name)}` : `/sources/${sourceId}/copy/${encodeURIComponent(name)}`;
