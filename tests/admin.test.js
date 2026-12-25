import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";

test("admin module is valid JavaScript", () => {
  const result = spawnSync(process.execPath, ["--check", new URL("../admin.js", import.meta.url).pathname], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});

test("admin upload handler reports completed uploads and refreshes the track count", async () => {
  const source = await readFile(new URL("../admin.js", import.meta.url), "utf8");
  assert.match(source, /if \(uploaded\) \{[\s\S]*?getUploadStatusMessage\(\{\s*state:\s*"success",\s*count:\s*uploaded\s*\}\)/);
  assert.match(source, /if \(uploaded\) \{[\s\S]*?await loadTrackCount\(\)/);
  assert.match(source, /uploadInput\.disabled = false/);
  assert.match(source, /uploadInput\.disabled = true/);
});
