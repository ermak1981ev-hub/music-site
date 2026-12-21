import test from "node:test";
import assert from "node:assert/strict";
import { getAudioUploadInfo, createAudioUploadBody, getUploadStatusMessage } from "../music.js";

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

test("shows the selected file while upload is in progress", () => {
  assert.equal(getUploadStatusMessage({ state: "uploading", fileName: "song.m4a" }), "Загружается: song.m4a");
});

test("shows a useful error when the upload request fails", () => {
  assert.equal(getUploadStatusMessage({ state: "error", fileName: "song.m4a", error: "Network error" }), "Ошибка загрузки song.m4a: Network error");
});

test("confirms the number of successfully added tracks", () => {
  assert.equal(getUploadStatusMessage({ state: "success", count: 2 }), "Успешно добавлено треков: 2.");
});

test("forces the normalized MIME type onto the uploaded Blob", () => {
  const original = new Blob(["audio data"], { type: "audio/x-m4a" });
  const uploadBody = createAudioUploadBody(original, "audio/mp4");
  assert.equal(uploadBody.type, "audio/mp4");
});
