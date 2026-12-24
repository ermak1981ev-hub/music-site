import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("admin login redirects authorized administrators to a dedicated dashboard", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  const home = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(home, /href="#admin"[^>]*>.*Админ/s);
  assert.match(app, /location\.href\s*=\s*["']admin\.html["']/);
  assert.match(app, /document\.querySelector\("#upload"\)\.hidden\s*=\s*true/);
  const home = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(home, /href="#admin"[^>]*>.*Админ/s);
  assert.match(home, /id="admin-dashboard-link"[^>]*href="admin\.html"/);
});

test("admin dashboard is separate from the public music catalog", async () => {
  const html = await readFile(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(html, /id="admin-dashboard"/);
  assert.match(html, /id="audio-files"/);
  assert.match(html, /id="stats-refresh"/);
  assert.match(html, /id="admin-logout"/);
  assert.doesNotMatch(html, /id="catalog"|id="track-list"|id="now-playing"/);
});

test("admin dashboard verifies the administrator role before showing controls", async () => {
  const js = await readFile(new URL("../admin.js", import.meta.url), "utf8");
  assert.match(js, /app_metadata\?\.role\s*===\s*["']admin["']/);
  assert.match(js, /location\.replace\(["']index\.html#admin["']\)/);
  assert.match(js, /supabase\.storage\.from\(["']music["']\)\.upload/);
  assert.match(js, /supabase\.from\(["']site_events["']\)/);
});
