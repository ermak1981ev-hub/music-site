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
