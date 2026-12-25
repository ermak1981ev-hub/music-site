import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const html = await readFile(new URL("../tiktok-studio.html", import.meta.url), "utf8");
const js = await readFile(new URL("../tiktok-studio.js", import.meta.url), "utf8");
const auth = await readFile(new URL("../tiktok-studio-auth.js", import.meta.url), "utf8");
const adminHtml = await readFile(new URL("../admin.html", import.meta.url), "utf8");
const indexHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");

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
test("audio editor supports dragging the range and previews only the chosen interval", () => {
  assert.match(js, /pointerdown/);
  assert.match(js, /pointermove/);
  assert.match(js, /decodeAudioData/);
  assert.match(js, /clip\.end/);
});
test("public homepage does not link to the TikTok studio", () => {
  assert.doesNotMatch(indexHtml, /href="tiktok-studio\.html"/);
});
test("admin dashboard links to the studio from its protected area", () => {
  assert.match(adminHtml, /href="tiktok-studio\.html"/);
});
test("studio stays hidden until its admin authorization check succeeds", () => {
  assert.match(html, /id="studio-content"[^>]*hidden/);
  assert.match(html, /tiktok-studio-auth\.js/);
  assert.match(auth, /isAdminUser/);
  assert.match(auth, /getSession/);
  assert.match(auth, /SIGNED_OUT/);
  assert.match(auth, /studio-content/);
});

test("studio declares its DOM lookup helper before first use", () => {
  assert.ok(js.indexOf('const $=id=>document.getElementById(id);') < js.indexOf('const wave=$("waveform")'));
});

test("audio editor uses one dual-handle range track for start and end", () => {
  assert.match(html, /id="clip-range-start"[^>]*type="range"/);
  assert.match(html, /id="clip-range-end"[^>]*type="range"/);
  assert.match(html, /id="clip-range-track"/);
  assert.match(js, /clip-range-start/);
  assert.match(js, /clip-range-end/);
  assert.match(js, /addEventListener\("input"/);
});

test("moving trim handles seeks or keeps audition playback synchronized with the selected range", () => {
  assert.match(js, /function syncPlaybackToClip\(which\)/);
  assert.match(js, /audio\.currentTime\s*=\s*clipStart/);
  assert.match(js, /audio\.addEventListener\("timeupdate"/);
  assert.match(js, /playhead/);
});
