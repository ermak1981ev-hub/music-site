import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../music.js", import.meta.url), "utf8");
const music = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));

test("exports a stable cover cache version instead of generating a new version per visit", () => {
  assert.match(music.COVER_CACHE_VERSION, /^\d{8}-\d+$/);
  assert.equal(music.COVER_CACHE_VERSION, "20261225-2");
});

const appSource = await readFile(new URL("../app.js", import.meta.url), "utf8");
const htmlSource = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("keeps the cover cache version mutable so an admin cover replacement can refresh", () => {
  assert.match(appSource, /let coverCacheVersion = COVER_CACHE_VERSION;/);
});

test("loads Google Fonts without blocking the initial page render", () => {
  assert.match(htmlSource, /rel="preload" as="style"[^>]*onload=/);
  assert.match(htmlSource, /<noscript>\s*<link[^>]+fonts\.googleapis\.com[^>]+rel="stylesheet"/);
});

test("preloads the hero artwork as a high-priority image", () => {
  assert.match(htmlSource, /rel="preload" as="image"[^>]+covers\/hero-banner\.svg[^>]+fetchpriority="high"/);
});

for (const page of ["account.html", "admin.html"]) {
  test(`loads Google Fonts asynchronously on ${page}`, async () => {
    const html = await readFile(new URL(`../${page}`, import.meta.url), "utf8");
    assert.match(html, /rel="preload" as="style"[^>]*fonts\.googleapis\.com[^>]*onload=/);
    assert.match(html, /<noscript>\s*<link[^>]+fonts\.googleapis\.com[^>]+rel="stylesheet"/);
    const withoutNoScriptFallback = html.replace(/<noscript>[\\s\\S]*?<\\/noscript>/, "");
    assert.doesNotMatch(withoutNoScriptFallback, /<link href="https:\/\/fonts\.googleapis\.com[^>]+rel="stylesheet">/);
  });
}
