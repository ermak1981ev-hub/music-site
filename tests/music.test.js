import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { getAudioUploadInfo, createAudioUploadBody, getUploadStatusMessage, getCatalogArtists, getCatalogTracks, getCatalogPlayId } from "../music.js";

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


test("lists unique artists in Russian alphabetical order", () => {
  assert.deepEqual(getCatalogArtists([
    { artist: "Яна" }, { artist: "Анна" }, { artist: "Анна" }, { artist: "" }
  ]), ["Анна", "Яна"]);
});

test("filters by artist and search text, then sorts titles alphabetically", () => {
  const tracks = [
    { title: "Ветер", artist: "Анна", genre: "Поп", duration: 120 },
    { title: "Альбом", artist: "Борис", genre: "Рок", duration: 180 },
    { title: "Ария", artist: "Анна", genre: "Рок", duration: 90 }
  ];
  assert.deepEqual(
    getCatalogTracks(tracks, { artist: "Анна", query: "я", sort: "title-asc" }).map(track => track.title),
    ["Ария"]
  );
});

test("keeps the newest-first source order for the default recent sort", () => {
  const tracks = [{ title: "Старый" }, { title: "Новый" }];
  assert.deepEqual(getCatalogTracks(tracks).map(track => track.title), ["Старый", "Новый"]);
});


test("resolves a track click from anywhere inside its cover", () => {
  const cover = { dataset: { play: "track-42" } };
  const target = { closest: selector => selector === "[data-play]" ? cover : null };
  assert.equal(getCatalogPlayId(target), "track-42");
});

test("keeps the explicit play button working inside a cover", () => {
  const playButton = { dataset: { play: "track-7" } };
  const target = { closest: selector => selector === "[data-play]" ? playButton : null };
  assert.equal(getCatalogPlayId(target), "track-7");
});

test("renders the main catalog cover as a play target", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  assert.match(app, /<div class="track-art" data-cover="\$\{cover\.variant\}" data-play="\$\{escapeHtml\(track\.id\)\}">/);
});


test("publishes catalog click fixes under a fresh app module URL", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /app\\.js\\?v=20261225-3/);
});


test("adds animated cosmic ambience and a larger cover to the full player", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(html, /class="player-ambience" aria-hidden="true"/);
  assert.match(html, /class="music-float music-float--one"/);
  assert.match(css, /\.player-ambience/);
  assert.match(css, /@keyframes playerNoteFloat/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /\.now-playing-art\s*\{[^}]*width:\s*min\(320px,\s*62vw\)/s);
});


test("keeps the cosmic player effects visible above legacy responsive styles", async () => {
  const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  const visibilityFix = css.slice(css.lastIndexOf("/* High-visibility cosmic player overrides */"));
  assert.match(visibilityFix, /\.now-playing-art\s*\{[^}]*width:\s*min\(360px,\s*72vw\)\s*!important/s);
  assert.match(visibilityFix, /\.music-float\s*\{[^}]*opacity:\s*\.9\s*!important/s);
  assert.match(visibilityFix, /\.player-ambience\s*\{[^}]*z-index:\s*0/s);
  assert.match(visibilityFix, /text-shadow:[^;]*0 0 36px/s);
  assert.match(visibilityFix, /@media\s*\(max-width:\s*700px\)[\s\S]*?\.now-playing-art\s*\{[^}]*width:\s*min\(250px,\s*62vw\)\s*!important/s);
});


test("syncs the full-player background with the selected visualizer", async () => {
  const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(app, /nowPlaying\.dataset\.visualizer\s*=\s*visualizerType/);
  assert.match(app, /visualizerType=getVisualizerType\(button\.dataset\.visualizer\);\s*nowPlaying\.dataset\.visualizer\s*=\s*visualizerType/);
  for (const mode of ["orb", "bars", "wave", "circle", "liquid"]) {
    assert.match(css, new RegExp(String.raw`\.now-playing\[data-visualizer=["']${mode}["']\]`));
  }
});
