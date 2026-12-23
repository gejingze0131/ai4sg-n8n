import { expect, test, type Page } from "@playwright/test";

// What the reviewers reported in December 2026: stored copies that could not be read, page numbers that stood still under a
// browser's page translation, source numbers the search did not know, sectors nobody could correct.
const stamp = Date.now();

async function expert(page: Page, name: string) {
  await page.goto("/register");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("E-mail").fill(`${name.toLowerCase().replace(/\W/g, "")}-${stamp}@ai4sg.test`);
  await page.getByLabel(/^Password/).fill("e2e-test-password-1");
  await page.getByRole("radio", { name: /^Expert/ }).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

// Chrome's translation puts every text into <font> elements
const translate = (page: Page) => page.evaluate(() => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), texts: Text[] = [];
  while (w.nextNode()) if ((w.currentNode as Text).data.trim()) texts.push(w.currentNode as Text);
  for (const n of texts) { const a = document.createElement("font"), b = document.createElement("font"); b.textContent = n.data; a.append(b); n.replaceWith(a); }
});

test("the page number follows on a page the browser translates", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const list of ["/sources", "/projects"]) {
    await page.goto(list);
    const nav = page.getByRole("navigation", { name: "Pages" });
    for (const n of [2, 3]) {
      await translate(page);
      await nav.getByRole("link", { name: /Next/ }).click();
      await expect(nav).toContainText(`Page ${n} of`);
      await expect(page).toHaveURL(new RegExp(`page=${n}`));
    }
  }
  // leaving a translated page must not break the site either
  await translate(page);
  await page.getByRole("link", { name: "Tools" }).first().click();
  await expect(page.getByRole("heading", { name: "Tools", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the numbers on the cards can be searched", async ({ page, request }) => {
  const s = (await (await request.get("/api/sources?sort=score")).json()).items.find((x: any) => x.project_code);
  for (const q of [`S${s.id}`, `s${s.id}`, s.project_code]) {
    const r = await (await request.get(`/api/search?q=${encodeURIComponent(q)}`)).json();
    expect(r.sources.map((x: any) => Number(x.id)), q).toContain(Number(s.id));
  }
  // a merged project is found under its old number too
  const old = await request.get("/projects/P-00303", { maxRedirects: 0 });
  if (old.status() === 307) {
    const into = old.headers().location.split("/").pop();
    expect((await (await request.get("/api/search?q=P-00303")).json()).projects.map((x: any) => x.code)).toContain(into);
    await page.goto("/projects?q=P-00303");
    await expect(page.locator(`main a[href="/projects/${into}"]`)).toHaveCount(1);
  }
  await page.goto(`/sources?q=S${s.id}`);
  await expect(page.locator(`main a[href="/sources/${s.id}"]`)).toHaveCount(1);
  await page.goto(`/projects?q=S${s.id}`);
  await expect(page.locator(`main a[href="/projects/${s.project_code}"]`)).toHaveCount(1);
  await page.getByLabel("Search projects, tools and sources").fill(`S${s.id}`);
  await expect(page.locator(`header a[href="/sources/${s.id}"]`)).toBeVisible();
});

test("a stored web page or XML opens as readable text", async ({ page }) => {
  await expert(page, "Reader");
  const items = (await (await page.request.get("/api/sources?sort=new")).json()).items;
  let id = 0, name = "";
  for (const x of items) {
    const f = (await (await page.request.get(`/api/sources/${x.id}`)).json()).source.files?.find((y: any) => /\.html$/.test(y.name ?? "") && !y.superseded);
    if (f) { id = Number(x.id); name = f.name; break; }
  }
  await page.goto(`/sources/${id}/copy/${name}`);
  await expect(page.locator(".reader h2")).toHaveText("Results");
  await expect(page.locator(".reader li")).toHaveCount(2);
  await expect(page.getByRole("link", { name: /Saved page layout/ })).toBeVisible();
  const saved = await page.request.get(`/api/sources/${id}/files/${name}`);
  expect(saved.headers()["content-security-policy"]).toContain("sandbox");
  expect(await saved.text()).toContain('<base href="http');
  expect((await page.request.get(`/api/sources/${id}/files/${name}?download=1`)).headers()["content-disposition"]).toContain("attachment");
  const xml = await page.request.get(`/api/sources/${id}/files/1-full_text.xml`, { headers: { Accept: "text/html" }, maxRedirects: 0 });
  expect([xml.status(), xml.headers().location]).toEqual([302, `/sources/${id}/copy/1-full_text.xml`]);
});

test("an expert corrects the sectors of a source; a visitor cannot", async ({ page, request }) => {
  const s = (await (await request.get("/api/sources?domain=education&sort=score")).json()).items.find((x: any) => x.domain_tags.length === 1);
  expect((await request.post(`/api/sources/${s.id}/domains`, { data: { domains: ["healthcare"] } })).status()).toBe(403);
  await expert(page, "Sectors");
  await page.goto(`/sources/${s.id}`);
  await page.getByRole("button", { name: /Wrong sector/ }).click();
  const box = page.getByRole("group", { name: "Sectors of this source" });
  await box.getByLabel("Healthcare").check();
  await box.getByLabel("Education").uncheck();
  await box.getByRole("button", { name: "Save" }).click();
  await expect(box).toHaveCount(0);
  await expect(page.locator("main .chips").first()).toContainText("Healthcare");
  expect((await (await page.request.get(`/api/sources/${s.id}`)).json()).source.domain_tags).toEqual(["healthcare"]);
  const own = (await (await page.request.get(`/api/sources/${s.id}`)).json()).source, seen = (await (await request.get(`/api/sources/${s.id}`)).json()).source;
  expect(own.domains_set_by.by).toBe("Sectors");
  expect(seen.domains_set_by).toBeUndefined();   // names are for experts
  expect((await page.request.post(`/api/sources/${s.id}/domains`, { data: { domains: ["sports"] } })).status()).toBe(400);
  await page.request.post(`/api/sources/${s.id}/domains`, { data: { domains: ["education"] } });
});
