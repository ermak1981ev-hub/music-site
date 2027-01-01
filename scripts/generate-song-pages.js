import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildSitemap,
  findExistingSongPage,
  getSongPageFileName,
  buildSongPage,
  buildSongDirectory
} from "./song-pages.js";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SITE_URL = "https://ermak1981ev-hub.github.io/music-site";
const SITEMAP_PATH = join(ROOT, "music-sitemap.xml");
const SONGS_DIR = join(ROOT, "songs");

function getExistingSongPaths(xml) {
  return [...String(xml).matchAll(/<loc>https:\/\/ermak1981ev-hub\.github\.io\/music-site\/(songs\/[^<]+)<\/loc>/g)]
    .map(match => match[1]);
}

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) {
    throw new Error("SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required.");
  }

  const response = await fetch(
    `${supabaseUrl.replace(/\/$/, "")}/rest/v1/music_tracks?select=id,title,artist,genre,duration,created_at&order=created_at.asc`,
    {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`
      }
    }
  );
  if (!response.ok) {
    throw new Error(`Supabase returned HTTP ${response.status}: ${await response.text()}`);
  }

  const tracks = await response.json();
  if (!Array.isArray(tracks)) throw new Error("Supabase music_tracks response is not an array.");

  let currentSitemap = "";
  try {
    currentSitemap = await readFile(SITEMAP_PATH, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const songPaths = getExistingSongPaths(currentSitemap);
  const knownPaths = new Set(songPaths);
  let created = 0;

  for (const track of tracks) {
    if (!track?.id || !String(track.title ?? "").trim()) continue;
    if (findExistingSongPage(track.id, [...knownPaths])) continue;

    const fileName = getSongPageFileName(track);
    const relativePath = `songs/${fileName}`;
    const absolutePath = join(SONGS_DIR, fileName);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, buildSongPage(track), "utf8");
    knownPaths.add(relativePath);
    created += 1;
    console.log(`Created ${relativePath}`);
  }

  const sitemap = buildSitemap([...knownPaths], SITE_URL);
  await writeFile(SITEMAP_PATH, sitemap, "utf8");

  const indexPath = join(ROOT, "index.html");
  const indexHtml = await readFile(indexPath, "utf8");
  const directoryHtml = buildSongDirectory(tracks);
  const markerPattern = /(<!-- SEO_SONG_DIRECTORY_START -->)[\\s\\S]*?(<!-- SEO_SONG_DIRECTORY_END -->)/;
  if (!markerPattern.test(indexHtml)) {
    throw new Error("SEO song directory markers are missing from index.html.");
  }
  const updatedIndex = indexHtml.replace(markerPattern, `$1\\n${directoryHtml}\\n          $2`);
  await writeFile(indexPath, updatedIndex, "utf8");
  console.log(`Processed ${tracks.length} tracks; created ${created} SEO pages; sitemap contains ${knownPaths.size} song URLs.`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
