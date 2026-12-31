import test from "node:test";
import assert from "node:assert/strict";
import { summarizeAnalytics, getAnalyticsRangeStart } from "../analytics.js";

const now = new Date("2026-12-31T12:00:00.000Z");
const event = (event_type, visitor_id, created_at, track_id = "track-1") => ({
  event_type, visitor_id, created_at, track_id, track_title: "Песня"
});

test("counts only events inside the selected time range", () => {
  const events = [
    event("page_view", "a", "2026-12-31T11:30:00.000Z"),
    event("page_view", "a", "2026-12-30T11:30:00.000Z"),
    event("play", "a", "2026-12-31T11:00:00.000Z")
  ];
  const summary = summarizeAnalytics(events, now, "24h");
  assert.equal(summary.visits, 1);
  assert.equal(summary.uniqueVisitors, 1);
  assert.equal(summary.plays, 1);
});

test("supports all-time statistics without dropping older events", () => {
  const events = [
    event("page_view", "a", "2026-01-01T00:00:00.000Z"),
    event("download", "a", "2026-12-31T11:00:00.000Z")
  ];
  const summary = summarizeAnalytics(events, now, "all");
  assert.equal(summary.visits, 1);
  assert.equal(summary.downloads, 1);
});

test("counts a visitor once even when they have multiple page views", () => {
  const events = [
    event("page_view", "a", "2026-12-31T11:00:00.000Z"),
    event("page_view", "a", "2026-12-31T10:00:00.000Z"),
    event("page_view", "b", "2026-12-31T09:00:00.000Z")
  ];
  assert.equal(summarizeAnalytics(events, now, "7d").uniqueVisitors, 2);
});

test("24-hour activity includes events from the previous calendar day", () => {
  const events = [
    event("page_view", "a", "2026-12-30T13:00:00.000Z"),
    event("play", "a", "2026-12-31T11:00:00.000Z")
  ];
  const summary = summarizeAnalytics(events, now, "24h");
  assert.equal(summary.daily[0].visits, 1);
  assert.equal(summary.daily[0].plays, 1);
});

test("range start is null for all-time and bounded for 30 days", () => {
  assert.equal(getAnalyticsRangeStart("all", now), null);
  assert.equal(getAnalyticsRangeStart("30d", now), "2026-12-01T12:00:00.000Z");
});
