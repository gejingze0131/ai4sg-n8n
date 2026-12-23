import { describe, expect, it } from "vitest";
import { parseCode, parseProjects, parseSources, Params, projectWhere } from "@/lib/filters";
import { bestCopy, copyHref, openUrl } from "@/lib/links";
import { whyNoPoints } from "@/lib/score";

describe("source links", () => {
  it("opens Europe PMC's broken PDF links on PubMed Central", () => {
    expect(openUrl("https://europepmc.org/articles/PMC7003589?pdf=render")).toBe("https://pmc.ncbi.nlm.nih.gov/articles/PMC7003589/");
    expect(openUrl("https://www.pib.gov.in/x?PRID=1")).toBe("https://www.pib.gov.in/x?PRID=1");
  });
  it("offers the uploaded document first, then the full text, and never a replaced one", () => {
    const files = [{ name: "1-main.html", kind: "main" }, { name: "2-upload.pdf", kind: "upload", part: "main", superseded: "x" }, { name: "3-full_text.xml", kind: "full_text" }, { kind: "main" }];
    expect(bestCopy(files)?.name).toBe("3-full_text.xml");
    expect(bestCopy([...files, { name: "4-upload.txt", kind: "upload", part: "main" }])?.name).toBe("4-upload.txt");
    expect(bestCopy([{ name: "2-upload.pdf", kind: "upload", part: "extra" }, { name: "1-main.html", kind: "main" }])?.name).toBe("1-main.html");
    expect(bestCopy([])).toBeUndefined();
  });
  it("opens a PDF as it is and everything else in the reading view", () => {
    expect(copyHref(37, "1-full_text.xml")).toBe("/sources/37/copy/1-full_text.xml");
    expect(copyHref(37, "1-main.pdf")).toBe("/api/sources/37/files/1-main.pdf");
  });
});

describe("numbers in the search box", () => {
  it.each([["S1095", { source: 1095 }], ["s 37", { source: 37 }], ["P-00015", { project: "P-00015" }], ["p15", { project: "P-00015" }], ["T-179", { tool: "T-00179" }], ["SMA 1", null], ["1095", null], ["", null]])("%s", (q, want) => expect(parseCode(q)).toEqual(want));
  it("follows the number of a merged project", () => {
    const p = new Params();
    expect(projectWhere(parseProjects({ q: "p303" }), p)).toMatch(/c\.code = COALESCE\(\(SELECT rd\.into_code FROM api\.project_redirects rd WHERE rd\.code = \$1\), \$1\)/);
    expect(p.values).toEqual(["P-00303"]);
  });
  it("finds the project of a source, for visitors only when it is analysed", () => {
    const p = new Params();
    expect(projectWhere(parseProjects({ q: "S1095" }), p)).toMatch(/sc\.id = \$1 AND sc\.state = 'analysed'/);
    expect(p.values).toEqual([1095]);
    expect(projectWhere(parseProjects({ q: "S1095" }), new Params(), { includePending: true })).not.toMatch(/state/);
    expect(parseSources({ q: "S1095" }).q).toBe("S1095");
  });
});

describe("why a criterion gave no points", () => {
  const country = { places: [{ name: "Bangladesh", level: "country" }] };
  it("says that a country alone is not a specific location", () => expect(whyNoPoints("location", { location: country })).toMatch(/only the country is named \(Bangladesh\).*region, district, city or site/));
  it("tells a missing place from a missing quote", () => {
    expect(whyNoPoints("location", { location: { places: [] } })).toMatch(/no place is named/);
    expect(whyNoPoints("location", { location: { places: [{ name: "Dhaka", level: "city" }] } })).toMatch(/quotes/);
  });
  it("explains the other criteria", () => {
    expect(whyNoPoints("implementation", { project: { implementing_org: "X", deployment_stage: "idea" } })).toMatch(/pilot/);
    expect(whyNoPoints("technology", { technology: { category: "unspecified" } })).toMatch(/what kind of AI/);
    expect(whyNoPoints("purpose", {})).toMatch(/social purpose/);
    expect(whyNoPoints("quantified", {})).toMatch(/figure/);
  });
});
