import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("registered users get a standalone dashboard matching the admin panel visual system", async () => {
  const html = await readFile(new URL("../account.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../account.css", import.meta.url), "utf8");

  assert.match(html, /class="account-page"/);
  assert.match(html, /id="user-welcome"/);
  assert.match(html, /id="account-overview"/);
  assert.match(html, /id="favorites-panel"/);
  assert.ok(css.includes(".user-welcome"));
  assert.ok(css.includes("linear-gradient(135deg,#142440"));
});

test("the user dashboard keeps profile, favorites and account security controls", async () => {
  const html = await readFile(new URL("../account.html", import.meta.url), "utf8");

  assert.match(html, /id="profile-details-form"/);
  assert.match(html, /id="profile-avatar-file"/);
  assert.match(html, /id="password-update-form"/);
  assert.match(html, /id="user-logout-button"/);
  assert.match(html, /id="open-favorites"/);
});

test("ordinary user dashboard hides administrator tools and management actions", async () => {
  const html = await readFile(new URL("../account.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../account.css", import.meta.url), "utf8");
  assert.doesNotMatch(html, /id="admin-track-rows"/);
  assert.ok(css.includes(".account-page .admin-access"));
  assert.ok(css.includes("display:none!important"));
});

test("profile and password forms handle thrown auth errors and always restore submit controls", async () => {
  const source = await readFile(new URL("../app.js", import.meta.url), "utf8");
  const profileStart = source.indexOf('profileForm?.addEventListener("submit"');
  const passwordStart = source.indexOf('passwordUpdateForm.addEventListener("submit"');
  assert.notEqual(profileStart, -1);
  assert.notEqual(passwordStart, -1);
  const profileEnd = source.indexOf('passwordUpdateForm.addEventListener("submit"', profileStart);
  const passwordEnd = source.indexOf('document.querySelector("#user-logout-button")', passwordStart);
  const profileHandler = source.slice(profileStart, profileEnd);
  const passwordHandler = source.slice(passwordStart, passwordEnd);
  for (const [name, handler] of [["profile", profileHandler], ["password", passwordHandler]]) {
  assert.ok(handler.includes("try {"), "logout handler should catch rejected sign-out requests");
  assert.ok(handler.includes("catch ("), "logout handler should show sign-out failures");
  assert.ok(handler.includes("finally {"), "logout handler should restore its button");
    assert.match(handler, /submitButton\.disabled\s*=\s*true/);
    assert.match(handler, /submitButton\.disabled\s*=\s*false/);
  }
});

test("user logout reports rejected sign-out requests without leaving an unhandled promise", async () => {
  const source = await readFile(new URL("../app.js", import.meta.url), "utf8");
  const start = source.indexOf('document.querySelector("#user-logout-button").addEventListener("click"');
  const end = source.indexOf('document.querySelector("#open-favorites")', start);
  assert.notEqual(start, -1);
  assert.ok(end > start);
  const handler = source.slice(start, end);
  assert.ok(handler.includes("try {"), "logout handler should catch rejected sign-out requests");
  assert.ok(handler.includes("catch ("), "logout handler should show sign-out failures");
  assert.ok(handler.includes("finally {"), "logout handler should restore its button");
  assert.ok(handler.includes("button.disabled = true"));
  assert.ok(handler.includes("button.disabled = false"));
});
