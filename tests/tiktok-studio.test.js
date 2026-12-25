import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const html = await readFile(new URL("../tiktok-studio.html", import.meta.url), "utf8");
const js = await readFile(new URL("../tiktok-studio.js", import.meta.url), "utf8");
test("TikTok studio exposes local cover and audio inputs", () => {
  assert.match(html, /id="cover-file"[^>]*accept="image\/\*"/);
  assert.match(html, /id="audio-file"[^>]*accept="audio\/\*"/);
});
test("studio records a vertical canvas with audio and downloads the result", () => {
  assert.match(js, /canvas\.captureStream\(30\)/);
  assert.match(js, /createMediaStreamDestination/);
  assert.match(js, /menya-ptitsy-rvut-iznutri-tiktok\.webm/);
});
test("studio does not upload selected media to a remote service", () => {
  assert.doesNotMatch(js, /fetch\s*\(/);
  assert.doesNotMatch(js, /XMLHttpRequest/);
});
test("studio provides a zoomable waveform and exact clip time fields", () => {
  assert.match(html, /id="audio-editor"/);
  assert.match(html, /id="waveform"/);
  assert.match(html, /id="zoom-in"/);
  assert.match(html, /id="zoom-out"/);
  assert.match(html, /id="clip-start-time"/);
  assert.match(html, /id="clip-end-time"/);
  assert.match(js, /decodeAudioData/);
  assert.match(js, /pointerdown/);
  assert.match(js, /pointermove/);
});
test("recording uses the selected segment and stops its recorder", () => {
  assert.match(js, /audio\.currentTime\s*=\s*clip\.start/);
  assert.match(js, /clip\.duration/);
  assert.match(js, /recorder\.stop\(\)/);
});

test("audio editor provides a zoomable waveform and precise start/end time fields", () => {
  assert.match(html, /id="audio-editor"/);
  assert.match(html, /id="waveform"/);
  assert.match(html, /id="zoom-in"/);
  assert.match(html, /id="zoom-out"/);
  assert.match(html, /id="clip-start-time"/);
  assert.match(html, /id="clip-end-time"/);
});
test("audio editor supports dragging the range and previews only the chosen interval", () => {
  assert.match(js, /pointerdown/);
  assert.match(js, /pointermove/);
  assert.match(js, /decodeAudioData/);
  assert.match(js, /clip\.end/);
  assert.match(js, /audio\.currentTime\s*=\s*clip\.start/);
});
