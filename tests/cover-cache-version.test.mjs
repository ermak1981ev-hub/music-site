import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../music.js", import.meta.url), "utf8");
const music = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

test("exports a stable cover cache version instead of generating a new version per visit", () => {
  assert.match(music.COVER_CACHE_VERSION, /^\d{8}-\d+$/);
  assert.equal(music.COVER_CACHE_VERSION, "20261225-2");
});
