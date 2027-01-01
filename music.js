export const tracks = [];

export function filterTracks(items, query) {
  const normalized = String(query ?? "").trim().toLocaleLowerCase();
  if (!normalized) return items;
  return items.filter((track) =>
    [track.title, track.artist, track.genre]
      .some((value) => String(value ?? "").toLocaleLowerCase().includes(normalized))
  );
}


export function getCatalogArtists(items = []) {
  return [...new Set(items
    .map(track => String(track?.artist ?? "").trim())
    .filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "ru", { sensitivity: "base", numeric: true }));
}

export function getCatalogTracks(items = [], options = {}) {
  const artist = String(options.artist ?? "").trim().toLocaleLowerCase();
  const filtered = filterTracks(items, options.query).filter(track =>
    !artist || String(track.artist ?? "").trim().toLocaleLowerCase() === artist
  );
  const sort = String(options.sort ?? "recent");
  if (sort === "recent") return filtered;
  const result = [...filtered];
  const compareText = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), "ru", {
    sensitivity: "base",
    numeric: true
  });
  if (sort === "title-asc") result.sort((a, b) => compareText(a.title, b.title));
  else if (sort === "title-desc") result.sort((a, b) => compareText(b.title, a.title));
  else if (sort === "artist-asc") result.sort((a, b) => compareText(a.artist, b.artist) || compareText(a.title, b.title));
  return result;
}

export function getCatalogPlayId(target) {
  return target?.closest?.("[data-play]")?.dataset?.play ?? null;
}

export function formatTrackCount(count) {
  const value = Math.max(0, Math.floor(Number(count) || 0));
  const lastTwo = value % 100;
  const last = value % 10;
  const noun = lastTwo >= 11 && lastTwo <= 14
    ? "композиций"
    : last === 1
      ? "композиция"
      : last >= 2 && last <= 4
        ? "композиции"
        : "композиций";
  return `${value} ${noun}`;
}

export function formatDuration(seconds) {
  const safeSeconds = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const minutes = Math.floor(safeSeconds / 60);
  return `${minutes}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

export function getAudioUploadInfo(file) {
  const name = String(file?.name ?? "");
  const type = String(file?.type ?? "").toLowerCase();
  const extension = name.split(".").pop()?.toLowerCase();

  // Android sometimes reports M4A files as application/octet-stream or an empty type.
  if (extension === "m4a") {
    return { supported: true, contentType: "audio/mp4" };
  }
  if (type.startsWith("audio/")) {
    return { supported: true, contentType: type };
  }
  return { supported: false, contentType: "" };
}

export function createAudioUploadBody(file, contentType) {
  return new Blob([file], { type: contentType });
}

export function getImageUploadInfo(file) {
  const name = String(file?.name ?? "");
  const type = String(file?.type ?? "").toLowerCase();
  const extension = name.split(".").pop()?.toLowerCase();
  const supportedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  const extensionTypes = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif"
  };
  if (supportedTypes.has(type)) return { supported: true, contentType: type };
  if (!type && extensionTypes[extension]) {
    return { supported: true, contentType: extensionTypes[extension] };
  }
  return { supported: false, contentType: "" };
}

export function createTrackMetadata(input = {}) {
  const title = String(input.title ?? "").trim();
  if (!title) throw new Error("Track title is required");
  const duration = Number(input.duration);
  return {
    id: input.id,
    title,
    artist: String(input.artist ?? "Неизвестный исполнитель").trim() || "Неизвестный исполнитель",
    genre: String(input.genre ?? "").trim(),
    duration: Number.isFinite(duration) && duration > 0 ? Math.floor(duration) : 0
  };
}

export function getUploadStatusMessage({ state, fileName = "", error = "", count = 0 } = {}) {
  if (state === "uploading") return `Загружается: ${fileName}`;
  if (state === "success") return `Успешно добавлено треков: ${count}.`;
  if (state === "error") return `Ошибка загрузки ${fileName}: ${error || "неизвестная ошибка"}`;
  if (state === "unsupported") return `${fileName}: не удалось определить аудиоформат файла.`;
  if (state === "too-large") return `${fileName}: файл больше 50 МБ.`;
  if (state === "login") return "Для загрузки войдите как администратор.";
  return "";
}

export function getTrackCover(track = {}) {
  const title = String(track.title ?? "").trim();
  const artist = String(track.artist ?? "").trim();
  const words = title.split(/\s+/).filter(Boolean);
  const initials = words.length > 1
    ? `${words[0][0]}${words[1][0]}`
    : (words[0] ?? "♫").slice(0, 2);
  const source = `${title}|${artist}`.toLocaleLowerCase();
  let hash = 0;
  for (const char of source) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return { initials: initials.toLocaleUpperCase(), variant: hash % 6 };
}


export function getTrackCoverPath(track = {}) {
  const id = String(track.id ?? "").trim();
  return id ? `track-covers/${id}` : "";
}

const optimizedCoverIds = new Set([
  "dcc56b5c-b4e2-4c40-8143-b91583d5559c",
  "f2d72c40-3fb2-4cd2-b087-5b75ee7ec34b",
  "bfc0d5ab-9150-459d-b3b2-48cda35272ac",
  "c27e1100-f052-4e85-ba1a-9a07a9d2493a",
  "cd563c01-e6b9-45c0-a04e-0e7c29babe13",
  "04224573-cb0a-42e0-aecc-fe0cc13b8eb3",
  "49021fbc-4a39-4f2f-af4f-b13145fa07f5",
  "e373a597-0721-420c-956c-f557cf8f1def",
  "98ff8c53-c6eb-4356-9b9f-de4314285147",
  "5739bd93-6a6d-43a8-ada9-c85b31b09378",
  "ec375e11-2be6-4e01-aca4-36d3a30b6c5b",
  "c2c07793-23ba-452d-b4a4-66e218e19566",
  "2ea7b6d5-8f10-49c0-a276-2675ef4e2f5f",
  "b31c7e25-bf2b-413d-a349-7377f3956b37",
  "ba429ca4-1b19-438b-ba0a-3cf93ba944dc",
  "6757ecbb-940e-4c67-8e3c-1de0018d6c93",
  "fa52b900-382e-470f-b5ec-6c018226275c",
  "154c1618-745c-4d2d-a025-c3e1e899f1f2",
  "dffb81e5-1fca-4344-aef1-a4259ca7cc28",
  "c55a12e8-a23f-4ef2-bd9b-523f0dc992a5",
  "362bf162-353b-4ea3-816d-2510f97e216c",
  "7595243b-6b65-4ece-897b-c92e5bcd975b",
  "5b9d4dd4-59a0-4252-931a-2919d161f012",
]);

export function getOptimizedCoverPath(track = {}) {
  const id = String(track.id ?? "").trim();
  return optimizedCoverIds.has(id) ? `./optimized-covers/${id}.webp` : "";
}

export function getDownloadFileName(track = {}) {
  const storedName = String(track.storage_path ?? "").split("/").pop() ?? "";
  const extension = storedName.match(/\.[a-z0-9]{1,8}$/i)?.[0] ?? "";
  const artist = String(track.artist ?? "").trim();
  const title = String(track.title ?? "").trim() || "song";
  const baseName = [artist, title].filter(Boolean).join(" - ");
  const safeName = baseName
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "");
  return `${safeName || "song"}${extension}`;
}


export function getCatalogView(hash = "") {
  return String(hash) === "#listen" ? "list" : "covers";
}


export function getNextTrackIndex(items = [], currentIndex = -1, options = {}) {
  if (!items.length) return -1;
  const repeatMode = ["off", "all", "one"].includes(options.repeatMode) ? options.repeatMode : "off";
  if (repeatMode === "one" && currentIndex >= 0) return currentIndex;
  if (options.shuffle && items.length > 1) {
    const candidates = items.map((_, index) => index).filter(index => index !== currentIndex);
    const randomValue = Number.isFinite(options.randomValue) ? options.randomValue : Math.random();
    return candidates[Math.min(candidates.length - 1, Math.floor(Math.max(0, Math.min(0.999999, randomValue)) * candidates.length))];
  }
  const nextIndex = currentIndex + 1;
  if (nextIndex < items.length) return nextIndex;
  return repeatMode === "all" ? 0 : -1;
}


export function getVisualizerType(value) {
  const allowed = ["bars", "wave", "circle", "orb", "liquid", "milkdrop"];
  return allowed.includes(String(value)) ? String(value) : "orb";
}


export function getCoverGlowSamples(frequencyData = [], sampleCount = 72) {
  const values = Array.from(frequencyData ?? []);
  const count = Math.max(1, Math.min(256, Math.floor(Number(sampleCount) || 72)));
  if (!values.length) return Array(count).fill(0);
  return Array.from({ length: count }, (_, index) => {
    const value = Number(values[Math.floor(index / count * values.length)]) || 0;
    return Math.max(0, Math.min(1, value / 255));
  });
}


export function getCoverGlowSideLevels(frequencyData = []) {
  const samples = getCoverGlowSamples(frequencyData, 64);
  const groupSize = samples.length / 4;
  return Array.from({ length: 4 }, (_, side) => {
    const values = samples.slice(side * groupSize, (side + 1) * groupSize);
    return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  });
}

export function getCoverGlowRayLengths(frequencyData = [], rayCount = 48, maxLength = 22) {
  const count = Math.max(1, Math.min(256, Math.floor(Number(rayCount) || 48)));
  const length = Math.max(0, Number(maxLength) || 0);
  return getCoverGlowSamples(frequencyData, count).map(level => level * length);
}


export function getOrbPalette(name = "deep-sea") {
  const palettes = {
    "deep-sea": {
      background: "#080f1b",
      deep: "#263746",
      teal: "#7f9baa",
      cyan: "#d7e4ed",
      mint: "#ffffff",
      glow: "#9eb8c8"
    }
  };
  return palettes[name] ?? palettes["deep-sea"];
}


export function getFavoriteTrackIds(rows = []) {
  return new Set((Array.isArray(rows) ? rows : [])
    .map(row => String(row?.track_id ?? "").trim())
    .filter(Boolean));
}


export function getNextRepeatMode(mode) {
  return ({ off: "all", all: "one", one: "off" })[mode] ?? "all";
}

export function getRepeatButtonPresentation(mode) {
  const normalized = ["off", "all", "one"].includes(mode) ? mode : "off";
  return {
    symbol: normalized === "one" ? "↻¹" : "↻",
    label: ({ off: "выключен", all: "всего списка", one: "одной песни" })[normalized]
  };
}


export function getCoverCoronaFlare(level = 0, pulse = 1, maxLength = 20) {
  const audio = Math.max(0, Math.min(1, Number(level) || 0));
  const beat = Math.max(0, Math.min(1, Number(pulse) || 0));
  const limit = Math.max(0, Number(maxLength) || 0);
  return {
    length: (2 + audio * limit) * beat,
    spread: 1.5 + audio * 5.5,
    opacity: Math.max(0, Math.min(1, (audio * .9 + .08) * beat))
  };
}



export function getCoverPersonMaskAlpha(values) {
  if (!values || typeof values.length !== "number") return new Uint8ClampedArray();
  const source = Array.from(values, value => Number(value) || 0);
  const binaryMask = source.every(value => value >= 0 && value <= 1);
  return Uint8ClampedArray.from(source, value =>
    Math.round(Math.max(0, Math.min(255, binaryMask ? value * 255 : value)))
  );
}


export function getCoverAudioMotion(frequencyData = []) {
  const values = Array.from(frequencyData ?? [], value =>
    Math.max(0, Math.min(255, Number(value) || 0)) / 255
  );
  const average = (start, end) => {
    const range = values.slice(start, Math.min(end, values.length));
    return range.length ? range.reduce((sum, value) => sum + value, 0) / range.length : 0;
  };
  // app.js uses fftSize=256: 128 bins at roughly 172 Hz per bin.
  const bass = average(0, 2);
  const mids = average(2, 18);
  const highs = average(18, 70);
  return {
    bass,
    mids,
    highs,
    beat: Math.max(0, Math.min(1, bass * .72 + mids * .28))
  };
}


export function getCoverBeatPulse(currentBass = 0, previousBass = 0, previousPulse = 0) {
  const current = Math.max(0, Math.min(1, Number(currentBass) || 0));
  const previous = Math.max(0, Math.min(1, Number(previousBass) || 0));
  const decay = Math.max(0, Math.min(1, Number(previousPulse) || 0));
  const attack = Math.max(0, current - previous) * 3.5;
  return Math.max(0, Math.min(1, Math.max(attack, decay * .72)));
}


export function getCoverArtworkLevels(motion = {}) {
  const level = value => Math.max(0, Math.min(1, Number(value) || 0));
  const bass = level(motion.bass);
  const mids = level(motion.mids);
  const highs = level(motion.highs);
  const beat = level(motion.beat);
  return {
    centralBird: level(beat * .8 + highs * .18),
    sideBirds: level(beat * .55 + mids * .35),
    hairGlow: level(bass * .25 + mids * .25 + beat * .3),
    featherSpark: level(highs * .55 + beat * .35)
  };
}

export function shouldAnimateCoverInterior(title) {
  return String(title || "").trim().toLocaleLowerCase("ru-RU") === "меня птицы рвут изнутри";
}


export const COVER_CACHE_VERSION = "20261225-2";

export function getVersionedCoverUrl(url, version) {
  const value = String(url ?? "");
  if (!value) return "";
  const separator = value.includes("?") ? "&" : "?";
  return `${value}${separator}v=${encodeURIComponent(String(version ?? ""))}`;
}


export function getTrackIdFromQuery(search = "") {
  const value = new URLSearchParams(String(search ?? "")).get("play") ?? "";
  const normalized = value.trim().toLowerCase();
  return /^[a-f0-9]{8}(?:[a-f0-9-]{0,28})$/.test(normalized) ? normalized : "";
}
