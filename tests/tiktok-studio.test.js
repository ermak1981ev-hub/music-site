import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const html = await readFile(new URL("../tiktok-studio.html", import.meta.url), "utf8");
const js = await readFile(new URL("../tiktok-studio.js", import.meta.url), "utf8");
const css = await readFile(new URL("../tiktok-studio.css", import.meta.url), "utf8");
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
});
test("recording uses the selected segment and stops its recorder", () => {
  assert.match(js, /audio\.currentTime\s*=\s*clip\.start/);
  assert.match(js, /clip\.duration/);
  assert.match(js, /recorder\.stop\(\)/);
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

test("trim handles are placed directly over the waveform with visible time labels", () => {
  assert.match(html, /id="wave-handles"/);
  assert.match(html, /id="clip-range-start"[^>]*type="range"/);
  assert.match(html, /id="clip-range-end"[^>]*type="range"/);
  assert.doesNotMatch(html, /id="clip-range-track"/);
  assert.match(html, /id="start-marker-label"/);
  assert.match(html, /id="end-marker-label"/);
  assert.match(css, /\.wave-handles/);
  assert.match(css, /width:\s*32px/);
  assert.match(js, /start-marker-label/);
  assert.match(js, /end-marker-label/);
  assert.match(js, /handles\.style\.width=wave\.width/);
});

test("moving trim handles seeks or keeps audition playback synchronized with the selected range", () => {
  assert.match(js, /function syncPlaybackToClip\(which\)/);
  assert.match(js, /audio\.currentTime\s*=\s*clipStart/);
  assert.match(js, /audio\.addEventListener\("timeupdate"/);
  assert.match(js, /audio\.currentTime\*pxPerSecond/);
  assert.match(js, /waveCtx\.moveTo\(px,16\)/);
});


test("pointer taps place the selected waveform boundary at the exact touched audio position", () => {
  assert.match(js, /waveScroll\.addEventListener\("pointerdown"/);
  assert.match(js, /const ratio=Math\.max\(0,Math\.min\(1,\(event\.clientX-rect\.left\)\/rect\.width\)\)/);
  assert.match(js, /const position=ratio\*audio\.duration/);
  assert.match(js, /const midpoint=\(clipStart\+clipEnd\)\/2/);
  assert.match(js, /const which=position<=midpoint\?"start":"end"/);
  assert.match(js, /clampClip\(which,position\)/);
  assert.match(js, /event\.target\.closest\("input\[type=range\]"\)/);
  assert.doesNotMatch(js, /waveScroll\.addEventListener\("click"/);
});



test("recording creates the media element source even when AudioContext already exists from waveform decoding", () => {
  assert.match(js, /function ensureRecordingAudioGraph\(\)/);
  assert.match(js, /if\(!sourceNode\)\{sourceNode=audioContext\.createMediaElementSource\(audio\);sourceNode\.connect\(audioContext\.destination\)\}/);
  assert.doesNotMatch(js, /if\(!audioContext\)\{audioContext=new\(window\.AudioContext\|\|window\.webkitAudioContext\)\(\);sourceNode=audioContext\.createMediaElementSource\(audio\)/);
  assert.match(js, /sourceNode\.connect\(destination\)/);
});

test("waveform trim range controls do not quantize pointer placement to tenths of a second", () => {
  assert.match(html, /id="clip-range-start"[^>]*step="any"/);
  assert.match(html, /id="clip-range-end"[^>]*step="any"/);
});

test("each caption has independent font and color controls applied to the video preview", () => {
  for (const id of ["intro","middle","title"]) {
    assert.match(html, new RegExp('id="' + id + '-font"'));
    assert.match(html, new RegExp('id="' + id + '-color"'));
    assert.ok(js.includes('getTextStyle("' + id + '")'));
  }
  assert.match(js, /ctx\.font=style\.font/);
  assert.match(js, /ctx\.fillStyle=style\.color/);
});

test("changing caption text, font, or color refreshes the preview immediately", () => {
  assert.match(js, /\["intro-text","middle-text","title-text","intro-font","middle-font","title-font","intro-color","middle-color","title-color"\]\.forEach/);
  assert.match(js, /refreshCaptionPreview\(\)\.catch\(\(\)=>draw\(previewStage===/);
});

test("caption font choices use distinct hosted font families and wait for canvas font loading", () => {
  assert.match(html, /fonts\.googleapis\.com\/css2/);
  assert.match(html, /value="Montserrat"/);
  assert.match(html, /value="Playfair Display"/);
  assert.match(html, /value="Oswald"/);
  assert.match(js, /document\.fonts\.load\(style\.font\)/);
  assert.match(js, /await document\.fonts\.ready/);
});


test("caption font controls preview the matching intro, middle, or final scene instead of always showing the intro", () => {
  assert.match(html, /id="preview-stage"/);
  assert.match(html, /option value="intro"/);
  assert.match(html, /option value="middle"/);
  assert.match(html, /option value="title"/);
  assert.match(js, /previewStage="intro"/);
  assert.match(js, /function refreshCaptionPreview\(\)/);
  assert.match(js, /draw\(previewStage==="intro"\?0:previewStage==="middle"\?10:22\)/);
  assert.match(js, /preview-stage/);
  assert.equal(js.includes(";\\\\n["), false);
});


test("cover selection decodes the chosen image before updating the canvas preview and reports unsupported formats", () => {
  assert.match(js, /async function loadImage\(file\)/);
  assert.match(js, /createImageBitmap\(file\)/);
  assert.match(js, /cover=decoded/);
  assert.match(js, /draw\(previewStage==="intro"\?0:previewStage==="middle"\?10:22\)/);
  assert.match(js, /Не удалось открыть обложку/);
  assert.match(js, /cover-name/);
});


test("studio offers adjustable animated cover motion and cinematic atmosphere", () => {
  assert.match(html, /id="motion-style"/);
  assert.match(html, /id="motion-strength"/);
  assert.match(js, /function drawFog\(t,strength\)/);
  assert.match(js, /function drawBirdFlock\(t,strength\)/);
  assert.match(js, /function previewAnimationLoop\(\)/);
  assert.match(js, /requestAnimationFrame\(previewAnimationLoop\)/);
  assert.match(js, /motion-style/);
  assert.match(js, /motion-strength/);
});


test("animated cover preview loop is started after initial draw", () => {
  assert.ok(js.indexOf("draw(0);") >= 0);
  assert.ok(js.indexOf("requestAnimationFrame(previewAnimationLoop);") > js.indexOf("draw(0);"));
});
