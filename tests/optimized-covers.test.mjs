import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../music.js", import.meta.url), "utf8");
const music = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
const { getOptimizedCoverPath } = music;

test("returns the local WebP path for a converted cover", () => {
  assert.equal(
    getOptimizedCoverPath({ id: "6757ecbb-940e-4c67-8e3c-1de0018d6c93" }),
    "./optimized-covers/6757ecbb-940e-4c67-8e3c-1de0018d6c93.webp"
  );
});

test("returns an empty path for a cover that has not been converted", () => {
  assert.equal(getOptimizedCoverPath({ id: "not-converted-yet" }), "");
});

test("trims IDs before looking up converted covers", () => {
  assert.equal(
    getOptimizedCoverPath({ id: "  6757ecbb-940e-4c67-8e3c-1de0018d6c93  " }),
    "./optimized-covers/6757ecbb-940e-4c67-8e3c-1de0018d6c93.webp"
  );
});
