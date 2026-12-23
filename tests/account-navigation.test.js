import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("empty favorites link opens the catalog page, not the hidden account-page catalog", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /<a href="index\.html#catalog">Перейти в каталог/);
  assert.doesNotMatch(app, /<a href="#catalog">Перейти в каталог/);
});
