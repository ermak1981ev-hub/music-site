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
    const withoutNoScriptFallback = html.replace(/<noscript>[\s\S]*?<\/noscript>/, "");
    assert.doesNotMatch(withoutNoScriptFallback, /<link href="https:\/\/fonts\.googleapis\.com[^>]+rel="stylesheet">/);
  });
}

const accountHtmlSource = await readFile(new URL("../account.html", import.meta.url), "utf8");
test("preloads the account page hero artwork using the same version as its image", () => {
  assert.match(accountHtmlSource, /rel="preload" as="image" href="covers\/hero-banner\.svg\?v=20261224-20" fetchpriority="high"/);
  assert.match(accountHtmlSource, /<img class="headphones-art" src="covers\/hero-banner\.svg\?v=20261224-20"/);
});

test("decodes lazy-loaded track covers asynchronously", () => {
  assert.equal((appSource.match(/class="track-cover-image"[^>]*loading="lazy" decoding="async"/g) || []).length, 2);
});

const adminHtmlSource = await readFile(new URL("../admin.html", import.meta.url), "utf8");
test("keeps the private admin page out of search engine indexes", () => {
  assert.match(adminHtmlSource, /<meta name="robots" content="noindex, nofollow">/);
});

test("uses unique IDs throughout the main page", () => {
  const ids = [...htmlSource.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size, "HTML IDs must be unique");
});

test("keeps every local link on the main page pointed at an existing file", async () => {
  const { access } = await import("node:fs/promises");
  const hrefs = [...htmlSource.matchAll(/\bhref=["']([^"'#?]+)(?:[?#][^"']*)?["']/g)]
    .map(match => match[1])
    .filter(href => !/^(?:https?:|mailto:|tel:|javascript:|#|\/)/i.test(href));
  const targets = [...new Set(hrefs)];
  for (const href of targets) {
    await assert.doesNotReject(
      access(new URL("../" + href.replace(/^\.\//, ""), import.meta.url)),
      `Missing local link target: ${href}`
    );
  }
});

test("gives every static and dynamically rendered button an explicit type", () => {
  for (const [sourceName, markup] of [["index.html", htmlSource], ["account.html", accountHtmlSource], ["admin.html", adminHtmlSource], ["app.js", appSource]]) {
    const buttons = [...markup.matchAll(/<button\b([^>]*)>/g)];
    assert.ok(buttons.length > 0, `Expected buttons in ${sourceName}`);
    for (const button of buttons) {
      assert.match(button[1], /\btype=["'](?:button|submit|reset)["']/i,
        `Button in ${sourceName} is missing an explicit type: <button${button[1]}>`);
    }
  }
});

const accountPageSource = await readFile(new URL("../account.html", import.meta.url), "utf8");
test("uses unique IDs throughout the account page", () => {
  const ids = [...accountPageSource.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size, "Account page HTML IDs must be unique");
});

test("associates password fields and visibility checkboxes with separate labels", () => {
  for (const id of ["signup-password", "login-password"]) {
    assert.match(accountPageSource, new RegExp(`<label for="${id}">Пароль</label>\\s*<input\\b(?=[^>]*\\bid="${id}")[^>]*\\btype="password"`));
  }
  assert.equal((accountPageSource.match(/<label class="password-toggle">/g) || []).length, 2);
  assert.doesNotMatch(accountPageSource, /<label>Пароль<input[^>]*type="password"[\\s\\S]*?<span class="password-toggle">/);
  assert.ok(appSource.includes("toggle.closest(\".account-form\")?.querySelector"));
});

test("keeps the private account page out of search engine indexes", () => {
  assert.match(accountHtmlSource, /<meta name="robots" content="noindex, nofollow">/);
});

test("handles thrown password-reset request errors without leaving an unhandled rejection", () => {
  const start = appSource.indexOf('document.querySelector("#password-reset-button").addEventListener("click"');
  const end = appSource.indexOf("function renderProfileAvatar", start);
  assert.ok(start >= 0 && end > start, "Password reset handler should be present");
  const handler = appSource.slice(start, end);
  assert.ok(handler.includes("try {"), "Password reset request should be guarded");
  assert.ok(handler.includes("catch (error)"), "Thrown request errors should be caught");
  assert.ok(handler.includes("Не удалось отправить письмо:"), "The user should receive a readable error");
});

const adminSource = await readFile(new URL("../admin.js", import.meta.url), "utf8");
test("handles thrown session-check errors on the admin page", () => {
  const start = adminSource.indexOf("async function requireAdmin()");
  const end = adminSource.indexOf("async function loadAnalytics", start);
  assert.ok(start >= 0 && end > start, "Admin session guard should be present");
  const guard = adminSource.slice(start, end);
  assert.ok(guard.includes("try {"), "Session lookup should be protected against network exceptions");
  assert.ok(guard.includes("catch (error)"), "Session lookup exceptions should be caught");
  assert.ok(guard.includes("Не удалось проверить вход"), "The page should show a useful status");
});


test("handles thrown analytics requests on the admin page", () => {
  const start = adminSource.indexOf("async function loadAnalytics()");
  const end = adminSource.indexOf("async function loadTrackCount", start);
  assert.ok(start >= 0 && end > start, "Analytics loader should be present");
  const loader = adminSource.slice(start, end);
  assert.ok(loader.includes("try {"), "Analytics request should catch thrown network errors");
  assert.ok(loader.includes("catch (error)"), "Analytics exceptions should be caught");
  assert.ok(loader.includes("Не удалось загрузить статистику"), "The admin should receive a readable error");
});

test("handles thrown track-count requests on the admin page", () => {
  const start = adminSource.indexOf("async function loadTrackCount()");
  const end = adminSource.indexOf("async function loadTracks", start);
  assert.ok(start >= 0 && end > start, "Track-count loader should be present");
  const loader = adminSource.slice(start, end);
  assert.ok(loader.includes("try {"), "Track-count request should catch thrown network errors");
  assert.ok(loader.includes("catch (error)"), "Track-count exceptions should be caught");
  assert.ok(loader.includes("Не удалось получить количество"), "The admin should receive a readable error");
});


test("handles thrown library-loading requests on the admin page", () => {
  const start = adminSource.indexOf("async function loadTracks()");
  const end = adminSource.indexOf("uploadInput.addEventListener", start);
  assert.ok(start >= 0 && end > start, "Track library loader should be present");
  const loader = adminSource.slice(start, end);
  assert.ok(loader.includes("try {"), "Library request should catch thrown network errors");
  assert.ok(loader.includes("catch (error)"), "Library exceptions should be caught");
  assert.ok(loader.includes("Не удалось загрузить библиотеку"), "The admin should receive a readable error");
});

test("handles thrown track-editing requests on the admin page", () => {
  const start = adminSource.indexOf('trackRows.addEventListener("click"');
  const end = adminSource.indexOf('document.querySelector("#stats-refresh")', start);
  assert.ok(start >= 0 && end > start, "Track actions should be present");
  const handler = adminSource.slice(start, end);
  assert.ok(handler.includes("try {"), "Track actions should catch thrown network errors");
  assert.ok(handler.includes("catch (error)"), "Track action exceptions should be caught");
  assert.ok(handler.includes("Ошибка операции"), "The admin should receive a readable action error");
});


test("keeps icon-only mobile navigation links accessible by name", () => {
  for (const label of ["Главная", "Каталог", "Кабинет", "Админ"]) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.match(htmlSource, new RegExp(`<a\\b(?=[^>]*aria-label="${escaped}")[^>]*>`),
      `Navigation link should have an accessible name: ${label}`);
  }
});
