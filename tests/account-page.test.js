import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("account page keeps the full music site available", async () => {
  const html = await readFile(new URL("../account.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../account.css", import.meta.url), "utf8");

  assert.match(html, /id="home"/);
  assert.match(html, /id="catalog"/);
  assert.match(html, /id="account"/);
  assert.match(html, /id="player"/);
  assert.doesNotMatch(css, /main\s*>\s*section:not\(#account\)[^{]*\{[^}]*display\s*:\s*none/i);
});
