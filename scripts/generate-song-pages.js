import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildSitemapOutputs,
  findExistingSongPage,
  getSongPageFileName,
  buildSongPage,
  needsSongPageUpdate,
  updateSongDirectory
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
  let updated = 0;

  for (const track of tracks) {
    if (!track?.id || !String(track.title ?? "").trim()) continue;

    const existingPath = findExistingSongPage(track.id, [...knownPaths]);
    const fileName = getSongPageFileName(track);
    const relativePath = `songs/${fileName}`;
    const absolutePath = join(ROOT, relativePath);
    const generatedHtml = buildSongPage(track);

    if (existingPath && existingPath !== relativePath) {
      knownPaths.delete(existingPath);
      try {
        await unlink(join(ROOT, existingPath));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }

    let existingHtml = "";
    try {
      existingHtml = await readFile(absolutePath, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }

    if (needsSongPageUpdate(existingHtml, generatedHtml)) {
      await mkdir(dirname(absolutePath), { recursive: true });
      await writeFile(absolutePath, generatedHtml, "utf8");
      if (existingHtml) {
        updated += 1;
        console.log(`Updated ${relativePath}`);
      } else {
        created += 1;
        console.log(`Created ${relativePath}`);
      }
    }

    knownPaths.add(relativePath);
  }

  const sitemapOutputs = buildSitemapOutputs([...knownPaths], SITE_URL);
  for (const [fileName, sitemap] of Object.entries(sitemapOutputs)) {
    await writeFile(join(ROOT, fileName), sitemap, "utf8");
  }

  const indexPath = join(ROOT, "index.html");
  const indexHtml = await readFile(indexPath, "utf8");
  const updatedIndex = updateSongDirectory(indexHtml, tracks);
  await writeFile(indexPath, updatedIndex, "utf8");
  console.log(`Processed ${tracks.length} tracks; created ${created} SEO pages; updated ${updated} SEO pages; sitemap contains ${knownPaths.size} song URLs.`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
