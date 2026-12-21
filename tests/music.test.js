import test from "node:test";
import assert from "node:assert/strict";
import { getAudioUploadInfo } from "../music.js";

test("accepts an M4A file when Android provides no MIME type", () => {
  assert.deepEqual(
    getAudioUploadInfo({ name: "song.m4a", type: "" }),
    { supported: true, contentType: "audio/mp4" }
  );
});

test("normalizes Android's generic MIME type for M4A", () => {
  assert.deepEqual(
    getAudioUploadInfo({ name: "song.M4A", type: "application/octet-stream" }),
    { supported: true, contentType: "audio/mp4" }
  );
});

test("rejects files that are not recognized as audio", () => {
  assert.deepEqual(
    getAudioUploadInfo({ name: "notes.txt", type: "" }),
    { supported: false, contentType: "" }
  );
});
