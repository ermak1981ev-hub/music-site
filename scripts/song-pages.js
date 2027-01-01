export const DEFAULT_SITE_URL = "https://ermak1981ev-hub.github.io/music-site";

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function safeJson(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export function slugifyTrackTitle(title) {
  const transliteration = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh",
    з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
    п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts",
    ч: "ch", ш: "sh", щ: "shch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya"
  };
  const normalized = String(title ?? "").trim().toLocaleLowerCase("ru-RU");
  const latin = [...normalized].map(character => transliteration[character] ?? character).join("");
  return latin
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "") || "track";
}

export function getSongPageFileName(track) {
  const id = String(track?.id ?? "").trim().toLowerCase();
  if (!/^[a-f0-9]{8,36}$/.test(id.replace(/-/g, "")) || id.replace(/-/g, "").length < 8) {
    throw new Error("Track must have a valid ID containing at least 8 hexadecimal characters.");
  }
  const idPrefix = id.replace(/-/g, "").slice(0, 8);
  return `${slugifyTrackTitle(track?.title)}-${idPrefix}.html`;
}

export function findExistingSongPage(trackId, paths = []) {
  const id = String(trackId ?? "").replace(/-/g, "").toLowerCase();
  if (id.length < 8) return "";
  return paths.find(path => {
    const match = String(path).match(/-([a-f0-9]{8,36})\.html$/i);
    return match && id.startsWith(match[1].toLowerCase());
  }) ?? "";
}

function formatIsoDuration(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!value) return "";
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const remainingSeconds = value % 60;
  return `PT${hours ? `${hours}H` : ""}${minutes ? `${minutes}M` : ""}${remainingSeconds ? `${remainingSeconds}S` : ""}`;
}

export function buildSongPage(track, siteUrl = DEFAULT_SITE_URL) {
  const id = String(track?.id ?? "").trim().toLowerCase();
  if (!/^[a-f0-9-]{8,36}$/.test(id) || id.replace(/-/g, "").length < 8) {
    throw new Error("Track ID is invalid.");
  }
  const title = String(track?.title ?? "").trim();
  if (!title) throw new Error("Track title is required.");
  const artist = String(track?.artist ?? "Неизвестный исполнитель").trim() || "Неизвестный исполнитель";
  const genre = String(track?.genre ?? "").trim();
  const fileName = getSongPageFileName({ id, title });
  const pageUrl = `${siteUrl.replace(/\/$/, "")}/songs/${fileName}`;
  const description = `«${title}» — композиция ${artist} на сайте «Музыкальная волна».${genre ? ` Жанр: ${genre}.` : ""} Слушайте песню онлайн.`;
  const escapedTitle = escapeHtml(title);
  const escapedArtist = escapeHtml(artist);
  const escapedGenre = escapeHtml(genre);
  const escapedDescription = escapeHtml(description);
  const recording = {
    "@context": "https://schema.org",
    "@type": "MusicRecording",
    name: title,
    byArtist: { "@type": "MusicGroup", name: artist },
    inLanguage: "ru",
    mainEntityOfPage: pageUrl,
    url: pageUrl
  };
  const duration = formatIsoDuration(track?.duration);
  if (duration) recording.duration = duration;
  const jsonLd = safeJson(recording);
  const playbackUrl = `../index.html?play=${encodeURIComponent(id)}#catalog`;

  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="index, follow">
  <meta name="description" content="${escapedDescription}">
  <link rel="canonical" href="${pageUrl}">
  <meta property="og:type" content="music.song">
  <meta property="og:locale" content="ru_RU">
  <meta property="og:site_name" content="Музыкальная волна">
  <meta property="og:title" content="${escapedTitle} — ${escapedArtist} | Музыкальная волна">
  <meta property="og:description" content="${escapedDescription}">
  <meta property="og:url" content="${pageUrl}">
  <meta property="og:image" content="${siteUrl}/covers/hero-banner.svg">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${escapedTitle} — ${escapedArtist}">
  <meta name="twitter:description" content="${escapedDescription}">
  <title>${escapedTitle} — ${escapedArtist} | Музыкальная волна</title>
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    :root{color-scheme:dark;font-family:Arial,sans-serif;background:#080d1b;color:#f4f6ff}
    *{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 0%,#243a5d 0%,#101a30 45%,#080d1b 100%)}
    main{width:min(680px,100%);padding:clamp(28px,6vw,56px);border:1px solid #ffffff24;border-radius:28px;background:#101a2bd9;box-shadow:0 24px 80px #0008}
    .brand{color:#a9c8ff;font-size:12px;letter-spacing:.18em;text-transform:uppercase}h1{font-size:clamp(32px,7vw,56px);line-height:1.08;margin:24px 0 12px}p{color:#bdc9dc;line-height:1.7}.artist{font-size:18px;color:#e0e8f7}.genre{font-size:13px;color:#a9c8ff}
    a{display:inline-block;margin-top:20px;padding:15px 22px;border-radius:999px;background:#c6ddff;color:#081326;text-decoration:none;font-weight:700}
    .note{margin-top:28px;font-size:13px;color:#8393ad}
  </style>
</head>
<body>
  <main>
    <div class="brand">♫ Музыкальная волна</div>
    <h1>${escapedTitle}</h1>
    <div class="artist">${escapedArtist}</div>
    ${genre ? `<div class="genre">${escapedGenre}</div>` : ""}
    <p>${escapedDescription}</p>
    <a href="${playbackUrl}">Слушать эту песню ↗</a>
    <div class="note">Музыка для души. Твоё настроение · Твоя волна.</div>
  </main>
</body>
</html>
`;
}

export function buildSitemap(songPaths = [], siteUrl = DEFAULT_SITE_URL) {
  const uniquePaths = [...new Set(songPaths.map(path => String(path).replace(/^\/+/, "")).filter(path => /^songs\/[a-z0-9-]+\.html$/i.test(path)))];
  const urls = [
    `  <url>\n    <loc>${siteUrl.replace(/\/$/, "")}/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    ...uniquePaths.map(path => `  <url>\n    <loc>${siteUrl.replace(/\/$/, "")}/${path}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.8</priority>\n  </url>`)
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}


export function buildSitemapOutputs(songPaths = [], siteUrl = DEFAULT_SITE_URL) {\n  const sitemap = buildSitemap(songPaths, siteUrl);\n  return {\n    "music-sitemap.xml": sitemap,\n    "sitemap.xml": sitemap\n  };\n}\n\nexport function buildSongDirectory(tracks = []) {
  const seen = new Set();
  const items = [];
  for (const track of tracks) {
    if (!track?.id || !String(track.title ?? "").trim()) continue;
    const trackId = String(track.id).replace(/-/g, "").toLowerCase();
    if (seen.has(trackId)) continue;
    seen.add(trackId);
    const fileName = getSongPageFileName(track);
    items.push(`          <li><a href="songs/${fileName}">${escapeHtml(String(track.title).trim())}</a></li>`);
  }
  return items.join("\n");
}


export function updateSongDirectory(indexHtml, tracks = []) {
  const source = String(indexHtml ?? "");
  const startMarker = "<!-- SEO_SONG_DIRECTORY_START -->";
  const endMarker = "<!-- SEO_SONG_DIRECTORY_END -->";
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker);
  if (start < 0 || end < 0 || end < start + startMarker.length ||
      source.indexOf(startMarker, start + startMarker.length) >= 0 ||
      source.indexOf(endMarker, end + endMarker.length) >= 0) {
    throw new Error("SEO song directory markers are missing, duplicated, or out of order.");
  }
  const directory = buildSongDirectory(tracks);
  return source.slice(0, start + startMarker.length) +
    "\n" + directory + "\n          " +
    source.slice(end);
}

export function needsSongPageUpdate(existingHtml, generatedHtml) {
  return String(existingHtml ?? "") !== String(generatedHtml ?? "");
}
