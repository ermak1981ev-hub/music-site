import test from "node:test";
import assert from "node:assert/strict";
import { tracks, filterTracks, formatDuration } from "./music.js";

test("catalog starts empty and can be filtered safely", () => {
  assert.deepEqual(filterTracks(tracks, ""), tracks);
  assert.deepEqual(filterTracks(tracks, "   "), tracks);
});

test("search matches title, artist and genre without case sensitivity", () => {
  const sample = [
    { title: "Northern Lights", artist: "A. Singer", genre: "Pop" },
    { title: "Blue Road", artist: "The Band", genre: "Rock" }
  ];
  assert.equal(filterTracks(sample, "NORTHERN").length, 1);
  assert.equal(filterTracks(sample, "the band")[0].title, "Blue Road");
  assert.equal(filterTracks(sample, "pop")[0].title, "Northern Lights");
});

test("duration is formatted as minutes and seconds", () => {
  assert.equal(formatDuration(0), "0:00");
  assert.equal(formatDuration(125), "2:05");
  assert.equal(formatDuration(-1), "0:00");
});


test("track metadata is normalized and has safe defaults", async () => {
  const { createTrackMetadata } = await import("./music.js");
  assert.deepEqual(createTrackMetadata({ id: 7, title: "  Song  ", artist: " Artist ", genre: " Pop ", duration: 125 }), {
    id: 7, title: "Song", artist: "Artist", genre: "Pop", duration: 125
  });
});

test("track metadata rejects blank titles and invalid durations", async () => {
  const { createTrackMetadata } = await import("./music.js");
  assert.throws(() => createTrackMetadata({ title: "   " }), /title/i);
  assert.equal(createTrackMetadata({ id: 1, title: "Song", duration: -3 }).duration, 0);
});

test("track cover storage path is stable and unique per track", async () => {
  const { getTrackCoverPath } = await import("./music.js");
  assert.equal(getTrackCoverPath({ id: "track-123" }), "track-covers/track-123");
  assert.equal(getTrackCoverPath({ id: null }), "");
});

test("download filename contains artist, title, and original extension", async () => {
  const { getDownloadFileName } = await import("./music.js");
  assert.equal(getDownloadFileName({ artist: "Исполнитель", title: "Дождь", storage_path: "abc/original-track.mp3" }), "Исполнитель - Дождь.mp3");
});

test("download filename falls back to title when artist is missing", async () => {
  const { getDownloadFileName } = await import("./music.js");
  assert.equal(getDownloadFileName({ artist: "", title: "Дождь", storage_path: "abc/song.m4a" }), "Дождь.m4a");
});

test("download filename removes filesystem-invalid characters", async () => {
  const { getDownloadFileName } = await import("./music.js");
  assert.equal(getDownloadFileName({ artist: "A/B", title: "Rain: Again?", storage_path: "abc/song.wav" }), "A_B - Rain_ Again_.wav");
});

test("catalog view follows the selected hash route", async () => {
  const { getCatalogView } = await import("./music.js");
  assert.equal(getCatalogView("#listen"), "list");
  assert.equal(getCatalogView("#catalog"), "covers");
  assert.equal(getCatalogView(""), "covers");
});


test("next track respects repeat modes", async () => {
  const { getNextTrackIndex } = await import("./music.js");
  const items = [{id:1},{id:2},{id:3}];
  assert.equal(getNextTrackIndex(items, 0, { repeatMode: "off" }), 1);
  assert.equal(getNextTrackIndex(items, 2, { repeatMode: "off" }), -1);
  assert.equal(getNextTrackIndex(items, 2, { repeatMode: "all" }), 0);
  assert.equal(getNextTrackIndex(items, 1, { repeatMode: "one" }), 1);
});

test("shuffle chooses a different track when possible", async () => {
  const { getNextTrackIndex } = await import("./music.js");
  const items = [{id:1},{id:2},{id:3}];
  assert.equal(getNextTrackIndex(items, 1, { shuffle: true, randomValue: 0 }), 0);
  assert.equal(getNextTrackIndex([{id:1}], 0, { shuffle: true }), -1);
});


test("visualizer mode accepts supported effects and falls back to the 3D orb", async () => {
  const { getVisualizerType } = await import("./music.js");
  assert.equal(getVisualizerType("orb"), "orb");
  assert.equal(getVisualizerType("wave"), "wave");
  assert.equal(getVisualizerType("liquid"), "liquid");
  assert.equal(getVisualizerType("dancer-girl"), "orb");
  assert.equal(getVisualizerType("dancer-boy"), "orb");
  assert.equal(getVisualizerType("unknown"), "orb");
});


test("3D orb palette defaults to deep navy and turquoise", async () => {
  const { getOrbPalette } = await import("./music.js");
  assert.deepEqual(getOrbPalette(), {
    background: "#080f1b",
    deep: "#263746",
    teal: "#7f9baa",
    cyan: "#d7e4ed",
    mint: "#ffffff",
    glow: "#9eb8c8"
  });
  assert.deepEqual(getOrbPalette("unknown"), getOrbPalette());
});


test("favorite track IDs are normalized and ignore missing values", async () => {
  const { getFavoriteTrackIds } = await import("./music.js");
  assert.deepEqual(getFavoriteTrackIds([{ track_id: 12 }, { track_id: "song-2" }, { track_id: null }, {}]), new Set(["12", "song-2"]));
  assert.deepEqual(getFavoriteTrackIds(null), new Set());
});


test("repeat button cycles through off, all, one and back to off", async () => {
  const { getNextRepeatMode } = await import("./music.js");
  assert.equal(getNextRepeatMode("off"), "all");
  assert.equal(getNextRepeatMode("all"), "one");
  assert.equal(getNextRepeatMode("one"), "off");
  assert.equal(getNextRepeatMode("unknown"), "all");
});

test("repeat button presentation clearly distinguishes playlist repeat from single-track repeat", async () => {
  const { getRepeatButtonPresentation } = await import("./music.js");
  assert.deepEqual(getRepeatButtonPresentation("off"), { symbol: "↻", label: "выключен" });
  assert.deepEqual(getRepeatButtonPresentation("all"), { symbol: "↻", label: "всего списка" });
  assert.deepEqual(getRepeatButtonPresentation("one"), { symbol: "↻¹", label: "одной песни" });
});

test("cover glow samples follow the audio spectrum around the artwork", async () => {
  const { getCoverGlowSamples } = await import("./music.js");
  assert.deepEqual(getCoverGlowSamples([0, 64, 128, 255], 4), [0, 64 / 255, 128 / 255, 1]);
  assert.deepEqual(getCoverGlowSamples([], 3), [0, 0, 0]);
  assert.deepEqual(getCoverGlowSamples([255], 2), [1, 1]);
});

test("cover glow side levels create four smooth audio-reactive regions", async () => {
  const { getCoverGlowSideLevels } = await import("./music.js");
  assert.deepEqual(getCoverGlowSideLevels([255, 255, 0, 0]), [1, 1, 0, 0]);
  assert.deepEqual(getCoverGlowSideLevels([]), [0, 0, 0, 0]);
  assert.deepEqual(getCoverGlowSideLevels([128]), [128 / 255, 128 / 255, 128 / 255, 128 / 255]);
});

test("cover glow ray lengths stay audio-reactive and within the requested range", async () => {
  const { getCoverGlowRayLengths } = await import("./music.js");
  assert.deepEqual(getCoverGlowRayLengths([0, 64, 128, 255], 4, 32), [0, 64 / 255 * 32, 128 / 255 * 32, 32]);
  assert.deepEqual(getCoverGlowRayLengths([], 3, 20), [0, 0, 0]);
});


test("cover corona creates soft audio-reactive flares rather than long rigid rays", async () => {
  const { getCoverCoronaFlare } = await import("./music.js");
  assert.deepEqual(getCoverCoronaFlare(0, 1, 20), { length: 2, spread: 1.5, opacity: 0.08 });
  assert.deepEqual(getCoverCoronaFlare(1, 1, 20), { length: 22, spread: 7, opacity: 0.98 });
  assert.equal(getCoverCoronaFlare(0.5, 0, 20).opacity, 0);
});


test("visualizer mode accepts MilkDrop as a supported full-screen effect", async () => {
  const { getVisualizerType } = await import("./music.js");
  assert.equal(getVisualizerType("milkdrop"), "milkdrop");
  assert.equal(getVisualizerType("unknown"), "orb");
});


test("interior cover animation is enabled only for the selected artwork", async () => {
  const { shouldAnimateCoverInterior } = await import("./music.js");
  assert.equal(shouldAnimateCoverInterior("Меня птицы рвут изнутри"), true);
  assert.equal(shouldAnimateCoverInterior("Дворовая"), false);
  assert.equal(shouldAnimateCoverInterior("  "), false);
});


test("person segmentation masks normalize binary and byte alpha values", async () => {
  const { getCoverPersonMaskAlpha } = await import("./music.js");
  assert.deepEqual(Array.from(getCoverPersonMaskAlpha([0, 1, 0.5])), [0, 255, 128]);
  assert.deepEqual(Array.from(getCoverPersonMaskAlpha([0, 64, 255])), [0, 64, 255]);
  assert.deepEqual(Array.from(getCoverPersonMaskAlpha(null)), []);
});


test("cover audio motion maps bass, mids and highs into bounded animation strengths", async () => {
  const { getCoverAudioMotion } = await import("./music.js");
  assert.deepEqual(getCoverAudioMotion([0, 0, 0, 0]), { bass: 0, mids: 0, highs: 0, beat: 0 });
  const motion = getCoverAudioMotion(Array(64).fill(255));
  assert.deepEqual(motion, { bass: 1, mids: 1, highs: 1, beat: 1 });
  assert.deepEqual(getCoverAudioMotion([]), { bass: 0, mids: 0, highs: 0, beat: 0 });
});


test("cover audio bands match the player's 256-point FFT frequency bins", async () => {
  const { getCoverAudioMotion } = await import("./music.js");
  const bassOnly = Array(128).fill(0);
  bassOnly[0] = 255;
  bassOnly[1] = 255;
  assert.deepEqual(getCoverAudioMotion(bassOnly), { bass: 1, mids: 0, highs: 0, beat: 0.72 });
});

test("cover beat pulse reacts to bass attacks and decays smoothly", async () => {
  const { getCoverBeatPulse } = await import("./music.js");
  assert.equal(getCoverBeatPulse(1, 0, 0), 1);
  assert.equal(getCoverBeatPulse(0, 0, 0.5), 0.36);
  assert.equal(getCoverBeatPulse(0, 0, 0), 0);
});


test("cover artwork audio levels emphasize bird pulses and keep every value bounded", async () => {
  const { getCoverArtworkLevels } = await import("./music.js");
  assert.deepEqual(getCoverArtworkLevels({ bass: 0, mids: 0, highs: 0, beat: 0 }), {
    centralBird: 0, sideBirds: 0, hairGlow: 0, featherSpark: 0
  });
  assert.deepEqual(getCoverArtworkLevels({ bass: 1, mids: 0, highs: 0, beat: 1 }), {
    centralBird: 0.8, sideBirds: 0.55, hairGlow: 0.55, featherSpark: 0.35
  });
  const levels = getCoverArtworkLevels({ bass: 9, mids: -2, highs: 4, beat: 8 });
  assert.ok(Object.values(levels).every(value => value >= 0 && value <= 1));
});


test("cover uploads accept GIF alongside JPEG, PNG and WebP", async () => {
  const { getImageUploadInfo } = await import("./music.js");
  assert.deepEqual(getImageUploadInfo({ name: "cover.gif", type: "image/gif" }), {
    supported: true, contentType: "image/gif"
  });
  assert.deepEqual(getImageUploadInfo({ name: "cover.png", type: "image/png" }), {
    supported: true, contentType: "image/png"
  });
  assert.deepEqual(getImageUploadInfo({ name: "cover.jpg", type: "image/jpeg" }), {
    supported: true, contentType: "image/jpeg"
  });
  assert.deepEqual(getImageUploadInfo({ name: "cover.webp", type: "image/webp" }), {
    supported: true, contentType: "image/webp"
  });
  assert.deepEqual(getImageUploadInfo({ name: "cover.svg", type: "image/svg+xml" }), {
    supported: false, contentType: ""
  });
});

test("cover upload type can be identified by extension when browser MIME type is empty", async () => {
  const { getImageUploadInfo } = await import("./music.js");
  assert.deepEqual(getImageUploadInfo({ name: "animated.GIF", type: "" }), {
    supported: true, contentType: "image/gif"
  });
});


test("cover image URLs receive a changing cache-busting version", async () => {
  const { getVersionedCoverUrl } = await import("./music.js");
  assert.equal(getVersionedCoverUrl("https://cdn.example/cover.gif", 123), "https://cdn.example/cover.gif?v=123");
  assert.equal(getVersionedCoverUrl("https://cdn.example/cover.gif?token=x", 456), "https://cdn.example/cover.gif?token=x&v=456");
  assert.equal(getVersionedCoverUrl("", 123), "");
});

test("uploaded track count uses correct Russian singular, paucal and plural forms", async () => {
  const { formatTrackCount } = await import("./music.js");
  assert.equal(formatTrackCount(0), "0 композиций");
  assert.equal(formatTrackCount(1), "1 композиция");
  assert.equal(formatTrackCount(2), "2 композиции");
  assert.equal(formatTrackCount(5), "5 композиций");
  assert.equal(formatTrackCount(21), "21 композиция");
  assert.equal(formatTrackCount(24), "24 композиции");
  assert.equal(formatTrackCount(11), "11 композиций");
});


test("direct-play query resolves a stable track id prefix", async () => {
  const { getTrackIdFromQuery } = await import("./music.js");
  assert.equal(getTrackIdFromQuery("?play=fe54e58d"), "fe54e58d");
  assert.equal(getTrackIdFromQuery("?play=FE54E58D"), "fe54e58d");
});

test("direct-play query rejects missing or unsafe identifiers", async () => {
  const { getTrackIdFromQuery } = await import("./music.js");
  assert.equal(getTrackIdFromQuery(""), "");
  assert.equal(getTrackIdFromQuery("?play=../admin"), "");
  assert.equal(getTrackIdFromQuery("?play=short"), "");
});
