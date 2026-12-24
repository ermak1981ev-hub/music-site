import test from "node:test";
import assert from "node:assert/strict";
import { getPostLoginPath } from "./auth-routing.js";

test("sends an administrator to the separate admin dashboard", () => {
  assert.equal(getPostLoginPath({ app_metadata: { role: "admin" } }), "admin.html");
});

test("sends a regular user to the personal account", () => {
  assert.equal(getPostLoginPath({ app_metadata: {}, user_metadata: { role: "admin" } }), "account.html");
});

test("sends a missing user to the personal account by default", () => {
  assert.equal(getPostLoginPath(null), "account.html");
});
