const EVENT_TYPES = new Set(["page_view", "play", "download"]);
const RANGE_DURATIONS = Object.freeze({
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000
});

export function summarizeAnalytics(events = [], now = new Date(), range = "all") {
  const end = new Date(now);
  const rangeKey = Object.hasOwn(RANGE_DURATIONS, range) || range === "all" ? range : "7d";
  const cutoff = rangeKey === "all" ? Number.NEGATIVE_INFINITY : end.getTime() - RANGE_DURATIONS[rangeKey];
  const validEvents = (Array.isArray(events) ? events : []).filter(event => {
    if (!event || !EVENT_TYPES.has(event.event_type)) return false;
    const timestamp = Date.parse(event.created_at);
    return Number.isFinite(timestamp) && timestamp >= cutoff && timestamp <= end.getTime();
  });

  const visits = validEvents.filter(event => event.event_type === "page_view");
  const uniqueVisitors = new Set(visits.map(event => event.visitor_id).filter(Boolean)).size;
  const plays = validEvents.filter(event => event.event_type === "play").length;
  const downloads = validEvents.filter(event => event.event_type === "download").length;
  const byTrack = new Map();

  for (const event of validEvents) {
    if (event.event_type !== "play" && event.event_type !== "download") continue;
    const trackId = String(event.track_id ?? event.track_title ?? "unknown");
    const entry = byTrack.get(trackId) ?? {
      trackId,
      title: String(event.track_title ?? "Без названия"),
      plays: 0,
      downloads: 0
    };
    if (event.event_type === "play") entry.plays += 1;
    if (event.event_type === "download") entry.downloads += 1;
    byTrack.set(trackId, entry);
  }

  const dailyDays = rangeKey === "24h" ? 1 : rangeKey === "30d" ? 30 : 7;
  const today = new Date(end);
  today.setUTCHours(0, 0, 0, 0);
  const daily = Array.from({ length: dailyDays }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - (dailyDays - 1 - index));
    const key = date.toISOString().slice(0, 10);
    const dayEvents = rangeKey === "24h" ? validEvents : validEvents.filter(event => event.created_at.slice(0, 10) === key);
    return {
      date: key,
      visits: dayEvents.filter(event => event.event_type === "page_view").length,
      plays: dayEvents.filter(event => event.event_type === "play").length,
      downloads: dayEvents.filter(event => event.event_type === "download").length
    };
  });

  return {
    range: rangeKey,
    visits: visits.length,
    uniqueVisitors,
    plays,
    downloads,
    topTracks: [...byTrack.values()].sort((a, b) =>
      b.plays - a.plays || b.downloads - a.downloads || a.title.localeCompare(b.title, "ru")
    ),
    daily
  };
}

export function getAnalyticsRangeStart(range, now = new Date()) {
  if (range === "all") return null;
  const duration = RANGE_DURATIONS[range] ?? RANGE_DURATIONS["7d"];
  return new Date(new Date(now).getTime() - duration).toISOString();
}
