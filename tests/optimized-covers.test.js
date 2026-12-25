import test from "node:test";
import assert from "node:assert/strict";
import { getOptimizedCoverPath } from "../music.js";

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
