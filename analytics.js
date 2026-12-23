const EVENT_TYPES = new Set(["page_view", "play", "download"]);

export function summarizeAnalytics(events = [], now = new Date()) {
  const validEvents = (Array.isArray(events) ? events : []).filter(event =>
    event && EVENT_TYPES.has(event.event_type) && Number.isFinite(Date.parse(event.created_at))
  );
  const visits = validEvents.filter(event => event.event_type === "page_view");
  const uniqueVisitors = new Set(visits.map(event => event.visitor_id).filter(Boolean)).size;
  const plays = validEvents.filter(event => event.event_type === "play").length;
  const downloads = validEvents.filter(event => event.event_type === "download").length;
  const byTrack = new Map();

  for (const event of validEvents) {
    if (!["play", "download"].includes(event.event_type)) continue;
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

  const end = new Date(now);
  end.setUTCHours(0, 0, 0, 0);
  const daily = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(end);
    date.setUTCDate(end.getUTCDate() - (6 - index));
    const key = date.toISOString().slice(0, 10);
    const dayEvents = validEvents.filter(event => event.created_at.slice(0, 10) === key);
    return {
      date: key,
      visits: dayEvents.filter(event => event.event_type === "page_view").length,
      plays: dayEvents.filter(event => event.event_type === "play").length,
      downloads: dayEvents.filter(event => event.event_type === "download").length
    };
  });

  return {
    visits: visits.length,
    uniqueVisitors,
    plays,
    downloads,
    topTracks: [...byTrack.values()].sort((a, b) => b.plays - a.plays || b.downloads - a.downloads || a.title.localeCompare(b.title, "ru")),
    daily
  };
}
