import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("empty favorites link opens the published home catalog with an absolute URL", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /<a href="https:\/\/ermak1981ev-hub\.github\.io\/music-site\/#catalog">Перейти в каталог/);
  assert.doesNotMatch(app, /<a href="#catalog">Перейти в каталог/);
});
