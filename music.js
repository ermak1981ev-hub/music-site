export const tracks = [];

export function filterTracks(items, query) {
  const normalized = String(query ?? "").trim().toLocaleLowerCase();
  if (!normalized) return items;
  return items.filter((track) =>
    [track.title, track.artist, track.genre]
      .some((value) => String(value ?? "").toLocaleLowerCase().includes(normalized))
  );
}

export function formatDuration(seconds) {
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  return `${minutes}:${String(safeSeconds % 60).padStart(2, "0")}`;
}
