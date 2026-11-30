import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DOWNLOAD_ACTION, DOWNLOAD_ACTIONS, downloadProblem } from "@/lib/vocab";

// What the library records when a download gives no text, and what a reviewer reads about it.
describe("download problems", () => {
  it.each([
    ["HTTP 403", /refuses automated downloads \(HTTP 403\)/],
    ["HTTP 429", /refuses automated downloads/],
    ["HTTP 404", /no longer at this address \(HTTP 404\)/],
    ["HTTP 503", /had an error \(HTTP 503\)/],
    ["HTTP 402", /answered HTTP 402/],
    ["fetch failed (CERT_HAS_EXPIRED)", /security certificate is invalid/],
    ["fetch failed (UNABLE_TO_VERIFY_LEAF_SIGNATURE)", /security certificate is invalid/],
    ["fetch failed (ERR_TLS_CERT_ALTNAME_INVALID)", /security certificate is invalid/],
    ["fetch failed (ENOTFOUND)", /address no longer exists/],
    ["fetch failed (UND_ERR_CONNECT_TIMEOUT)", /did not answer/],
    ["The operation was aborted due to timeout", /did not answer/],
    ["fetch failed", /could not be reached/],
    ["larger than 40 MB", /larger than 40 MB/],
    ["larger than 100 MB", /larger than 100 MB/],
    ["only a few words of text", /no text of its own/],
    ["no text", /no text of its own/],
    ["bot check or redirect page instead of the content", /bot check/],
    ["unsupported type image/png", /Not a PDF or a web page \(image\/png\)/],
    [null, /No readable text/],
  ])("%s", (raw, label) => expect(downloadProblem(raw).label).toMatch(label));

  it("always says what to do next", () => {
    for (const raw of ["HTTP 403", "HTTP 404", "fetch failed (CERT_HAS_EXPIRED)", "fetch failed", "", "something new"]) expect(downloadProblem(raw).hint).toMatch(/browser|title/);
  });

  it("names every action the database can give", () => {
    for (const a of DOWNLOAD_ACTIONS) expect(DOWNLOAD_ACTION[a]?.label).toBeTruthy();
    // every value api.download_action (db/web-schema.sql) can return has a label here
    const sql = fs.readFileSync(path.resolve(import.meta.dirname, "../../db/web-schema.sql"), "utf8");
    const fn = sql.slice(sql.indexOf("FUNCTION api.download_action"), sql.indexOf("$$ LANGUAGE", sql.indexOf("FUNCTION api.download_action")));
    const values = [...fn.matchAll(/(?:THEN|ELSE) '([a-z_]+)'/g)].map((m) => m[1]);
    expect(values.length).toBeGreaterThan(2);
    for (const v of values) expect(DOWNLOAD_ACTIONS).toContain(v);
  });
});
