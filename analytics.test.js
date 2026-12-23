import test from "node:test";
import assert from "node:assert/strict";
import { summarizeAnalytics } from "./analytics.js";

test("summarizes visits, unique visitors, plays, downloads and per-track totals", () => {
  const events = [
    { event_type: "page_view", visitor_id: "a", created_at: "2026-12-23T08:00:00Z" },
    { event_type: "page_view", visitor_id: "a", created_at: "2026-12-23T08:01:00Z" },
    { event_type: "page_view", visitor_id: "b", created_at: "2026-12-23T08:02:00Z" },
    { event_type: "play", visitor_id: "a", track_id: "1", track_title: "Дождь", created_at: "2026-12-23T08:03:00Z" },
    { event_type: "download", visitor_id: "b", track_id: "1", track_title: "Дождь", created_at: "2026-12-23T08:04:00Z" },
    { event_type: "play", visitor_id: "a", track_id: "2", track_title: "Зима", created_at: "2026-12-23T08:05:00Z" }
  ];
  const result = summarizeAnalytics(events, new Date("2026-12-23T12:00:00Z"));
  assert.equal(result.visits, 3);
  assert.equal(result.uniqueVisitors, 2);
  assert.equal(result.plays, 2);
  assert.equal(result.downloads, 1);
  assert.deepEqual(result.topTracks[0], { trackId: "1", title: "Дождь", plays: 1, downloads: 1 });
});

test("ignores malformed events and returns daily totals for the last seven days", () => {
  const events = [
    { event_type: "page_view", visitor_id: "a", created_at: "2026-12-23T08:00:00Z" },
    { event_type: "play", visitor_id: "a", track_id: "1", track_title: "Дождь", created_at: "2026-12-01T08:00:00Z" },
    { event_type: "unknown", visitor_id: "x", created_at: "2026-12-23T08:00:00Z" },
    null
  ];
  const result = summarizeAnalytics(events, new Date("2026-12-23T12:00:00Z"));
  assert.equal(result.visits, 1);
  assert.equal(result.plays, 1);
  assert.equal(result.daily.length, 7);
  assert.equal(result.daily.at(-1).visits, 1);
  assert.equal(result.daily.at(-1).plays, 0);
});
