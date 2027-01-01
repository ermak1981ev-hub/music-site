import test from "node:test";
import assert from "node:assert/strict";
import {
  slugifyTrackTitle,
  getSongPageFileName,
  buildSongPage,
  buildSitemap,
  buildSitemapOutputs,
  findExistingSongPage,
  buildSongDirectory,
  updateSongDirectory,
  needsSongPageUpdate
} from "../scripts/song-pages.js";

test("song titles become readable stable Russian URL slugs", () => {
  assert.equal(slugifyTrackTitle("Новая песня!"), "novaya-pesnya");
  assert.equal(slugifyTrackTitle("  Rain & Snow  "), "rain-snow");
  assert.equal(slugifyTrackTitle("♫"), "track");
});

test("new song pages use the same SEO metadata and direct playback route", () => {
  const track = {
    id: "12345678-1234-4234-8234-123456789abc",
    title: "Новая песня",
    artist: "E. V.",
    genre: "Поп",
    duration: 185
  };
  const html = buildSongPage(track);
  assert.match(html, /<meta name="robots" content="index, follow">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/ermak1981ev-hub\.github\.io\/music-site\/songs\/novaya-pesnya-12345678\.html">/);
  assert.match(html, /property="og:type" content="music.song"/);
  assert.match(html, /name="twitter:card" content="summary"/);
  assert.match(html, /"@type":"MusicRecording"/);
  assert.match(html, /"duration":"PT3M5S"/);
  assert.match(html, /href="\.\.\/index\.html\?play=12345678-1234-4234-8234-123456789abc#catalog"/);
  assert.match(html, /Новая песня/);
  assert.match(html, /E\. V\./);
  assert.match(html, /Поп/);
});

test("song page output escapes database text before writing HTML or JSON-LD", () => {
  const html = buildSongPage({
    id: "aaaaaaaa-1234-4234-8234-123456789abc",
    title: 'A <script>alert("x")</script>',
    artist: "Artist & Co",
    genre: "Rock <Pop>"
  });
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Artist &amp; Co/);
});

test("song page filename includes a stable ID prefix", () => {
  assert.equal(
    getSongPageFileName({ id: "12345678-1234-4234-8234-123456789abc", title: "Новая песня" }),
    "novaya-pesnya-12345678.html"
  );
});

test("existing song page is matched by its stored track ID prefix", () => {
  assert.equal(
    findExistingSongPage(
      "12345678-1234-4234-8234-123456789abc",
      ["songs/old-title-12345678.html", "songs/another-87654321.html"]
    ),
    "songs/old-title-12345678.html"
  );
  assert.equal(findExistingSongPage("aaaaaaaa-1234", ["songs/song-bbbbbbbb.html"]), "");
});

test("sitemap includes the homepage and unique song URLs", () => {
  const xml = buildSitemap([
    "songs/one-12345678.html",
    "songs/one-12345678.html",
    "songs/two-87654321.html"
  ]);
  assert.match(xml, /<loc>https:\/\/ermak1981ev-hub\.github\.io\/music-site\/\<\/loc>/);
  assert.equal((xml.match(/<loc>/g) ?? []).length, 3);
  assert.match(xml, /songs\/two-87654321\.html/);
});

test("primary and compatibility sitemap files contain identical current URLs", () => {
  const outputs = buildSitemapOutputs([
    "songs/one-12345678.html",
    "songs/two-87654321.html"
  ]);
  assert.deepEqual(Object.keys(outputs).sort(), ["music-sitemap.xml", "sitemap.xml"]);
  assert.equal(outputs["music-sitemap.xml"], outputs["sitemap.xml"]);
  assert.equal((outputs["sitemap.xml"].match(/<loc>/g) ?? []).length, 3);
});

test("SEO song directory contains every valid track exactly once with escaped titles", () => {
  const html = buildSongDirectory([
    { id: "12345678-1234-4234-8234-123456789abc", title: "Новая песня" },
    { id: "87654321-1234-4234-8234-123456789abc", title: "A & B <Live>" },
    { id: "12345678-1234-4234-8234-123456789abc", title: "Повтор ID" },
    { id: "aaaaaaaa-1234-4234-8234-123456789abc", title: "   " }
  ]);
  assert.equal((html.match(/<li>/g) ?? []).length, 2);
  assert.match(html, /novaya-pesnya-12345678\.html/);
  assert.match(html, /A &amp; B &lt;Live&gt;/);
  assert.doesNotMatch(html, /Повтор ID/);
});

test("SEO directory updater replaces only the marked block and is idempotent", () => {
  const source = `<ul>\n<!-- SEO_SONG_DIRECTORY_START -->\nold item\n<!-- SEO_SONG_DIRECTORY_END -->\n</ul>`;
  const tracks = [{ id: "12345678-1234-4234-8234-123456789abc", title: "Новая песня" }];
  const updated = updateSongDirectory(source, tracks);
  assert.match(updated, /<li><a href="songs\/novaya-pesnya-12345678\.html">Новая песня<\/a><\/li>/);
  assert.doesNotMatch(updated, /old item/);
  assert.equal(updateSongDirectory(updated, tracks), updated);
});

test("existing SEO page is refreshed when track metadata changes", () => {
  const previous = buildSongPage({
    id: "12345678-1234-4234-8234-123456789abc",
    title: "Новая песня",
    artist: "Старое имя",
    genre: "Поп",
    duration: 185
  });
  const current = buildSongPage({
    id: "12345678-1234-4234-8234-123456789abc",
    title: "Новая песня",
    artist: "Новое имя",
    genre: "Рок",
    duration: 200
  });

  assert.equal(needsSongPageUpdate(previous, previous), false);
  assert.equal(needsSongPageUpdate(previous, current), true);
});
