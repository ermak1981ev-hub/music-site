import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";
import { filterTracks, formatDuration, createTrackMetadata, getAudioUploadInfo, createAudioUploadBody, getUploadStatusMessage, getTrackCover, getTrackCoverPath, getDownloadFileName, getCatalogView, getNextTrackIndex, getVisualizerType, getOrbPalette } from "./music.js?v=20261223-5";
import { summarizeAnalytics } from "./analytics.js?v=20261223-1";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const audio = document.querySelector("#audio");
const list = document.querySelector("#track-list");
const catalog = document.querySelector("#catalog");
const catalogTitle = document.querySelector("#catalog-title");
const catalogViewLink = document.querySelector("#catalog-view-link");
const search = document.querySelector("#search");
const fileInput = document.querySelector("#audio-files");
const uploadMessage = document.querySelector("#upload-message");
const player = document.querySelector("#player");
const playToggle = document.querySelector("#play-toggle");
const progress = document.querySelector("#progress");
const currentTime = document.querySelector("#current-time");
const totalTime = document.querySelector("#total-time");
const playerTitle = document.querySelector("#player-title");
const playerArtist = document.querySelector("#player-artist");
const playerCover = document.querySelector("#player-cover");
const playerDownload = document.querySelector("#player-download");
const nowPlaying = document.querySelector("#now-playing");
const nowPlayingCover = document.querySelector("#now-playing-cover");
const nowPlayingTitle = document.querySelector("#now-playing-title");
const nowPlayingArtist = document.querySelector("#now-playing-artist");
const fullPlayToggle = document.querySelector("#full-play-toggle");
const fullProgress = document.querySelector("#full-progress");
const fullCurrentTime = document.querySelector("#full-current-time");
const fullTotalTime = document.querySelector("#full-total-time");
const fullPlayerDownload = document.querySelector("#full-player-download");
const visualizerCanvas = document.querySelector("#audio-visualizer");
let repeatMode = "off";
let shuffleEnabled = false;
let visualizerType = "orb";
let audioContext = null;
let analyser = null;
let visualizerFrame = 0;
const loginForm = document.querySelector("#login-form");
const logoutButton = document.querySelector("#logout-button");
const authStatus = document.querySelector("#auth-status");
const adminMessage = document.querySelector("#admin-message");
const adminStats = document.querySelector("#admin-stats");
const statsSection = document.querySelector("#stats");
const statsMessage = document.querySelector("#stats-message");
let tracks = [];
let activeId = null;
let isAdmin = false;
const visitorId = getVisitorId();

function getVisitorId() {
  try {
    const saved = localStorage.getItem("music-site-visitor-id");
    if (saved) return saved;
    const created = crypto.randomUUID();
    localStorage.setItem("music-site-visitor-id", created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

async function logAnalyticsEvent(eventType, track = null) {
  try {
    await supabase.from("site_events").insert({
      event_type: eventType,
      visitor_id: visitorId,
      track_id: track?.id == null ? null : String(track.id),
      track_title: track?.title == null ? null : String(track.title).slice(0, 120),
      page_path: location.pathname.slice(0, 255)
    });
  } catch {
    // Analytics must never interrupt listening if tracking is unavailable.
  }
}

function recordVisit() {
  try {
    if (sessionStorage.getItem("music-site-visit-recorded")) return;
    sessionStorage.setItem("music-site-visit-recorded", "1");
  } catch {
    // Continue without session-based de-duplication if storage is blocked.
  }
  void logAnalyticsEvent("page_view");
}

function renderAnalytics(summary) {
  document.querySelector("#stats-visits").textContent = summary.visits.toLocaleString("ru-RU");
  document.querySelector("#stats-unique").textContent = summary.uniqueVisitors.toLocaleString("ru-RU");
  document.querySelector("#stats-plays").textContent = summary.plays.toLocaleString("ru-RU");
  document.querySelector("#stats-downloads").textContent = summary.downloads.toLocaleString("ru-RU");

  const maxValue = Math.max(1, ...summary.daily.flatMap(day => [day.visits, day.plays, day.downloads]));
  document.querySelector("#stats-daily").innerHTML = summary.daily.map(day => {
    const label = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(day.date + "T00:00:00Z"));
    const bar = (name, value) => '<span class="stats-bar-row"><span>' + name + ': <b>' + value + '</b></span><i><em style="width:' + (value / maxValue * 100) + '%"></em></i></span>';
    return '<div class="stats-day"><strong>' + label + '</strong><div>' + bar("Визиты", day.visits) + bar("Слушали", day.plays) + bar("Скачали", day.downloads) + '</div></div>';
  }).join("");

  const rows = summary.topTracks.slice(0, 10);
  document.querySelector("#stats-track-rows").innerHTML = rows.length
    ? rows.map(track => '<tr><td>' + escapeHtml(track.title) + '</td><td>' + track.plays + '</td><td>' + track.downloads + '</td></tr>').join("")
    : '<tr><td colspan="3">Пока нет прослушиваний и скачиваний.</td></tr>';
}

function updateCatalogView() {
  const view = getCatalogView(location.hash);
  catalog.classList.toggle("compact-view", view === "list");
  catalogTitle.textContent = view === "list" ? "Список композиций" : "Каталог треков";
  catalogViewLink.hidden = view !== "list";
}

window.addEventListener("hashchange", updateCatalogView);
updateCatalogView();

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function publicUrl(path) {
  return supabase.storage.from("music").getPublicUrl(path).data.publicUrl;
}
function publicDownloadUrl(track) {
  return `${publicUrl(track.storage_path)}?download=${encodeURIComponent(getDownloadFileName(track))}`;
}
function render() {
  const visible = filterTracks(tracks, search.value);
  document.querySelector("#track-count").textContent = `${tracks.length} ${tracks.length === 1 ? "трек" : tracks.length < 5 ? "трека" : "треков"}`;
  if (!visible.length) {
    list.innerHTML = '<div class="empty-state"><span class="empty-icon">♫</span><h3>Здесь пока тихо</h3><p>В общей библиотеке пока нет композиций.</p></div>';
    return;
  }
  list.innerHTML = visible.map(track => {
    const cover = getTrackCover(track);
    return `<div class="track-row">
      <div class="track-art" data-cover="${cover.variant}">
        <span aria-hidden="true">${escapeHtml(cover.initials)}</span>
        <img class="track-cover-image" src="${publicUrl(getTrackCoverPath(track))}" alt="" loading="lazy">
        <button class="track-play" data-play="${track.id}" aria-label="Воспроизвести ${escapeHtml(track.title)}">${activeId === track.id && !audio.paused ? "Ⅱ" : "▶"}</button>
      </div>
      <div class="track-meta"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.artist)}${track.genre ? " · " + escapeHtml(track.genre) : ""}</span></div>
      <span class="track-duration">${formatDuration(track.duration)}</span>
      ${isAdmin ? `<button class="edit-track" data-edit="${track.id}" aria-label="Редактировать">✎</button><button class="remove-track" data-remove="${track.id}" aria-label="Удалить">×</button>` : ""}
      ${isAdmin && track.editing ? `<form class="track-editor" data-edit-form="${track.id}"><label>Название<input name="title" maxlength="120" required value="${escapeHtml(track.title)}"></label><label>Исполнитель<input name="artist" maxlength="120" value="${escapeHtml(track.artist)}"></label><label>Жанр<input name="genre" maxlength="60" value="${escapeHtml(track.genre)}"></label><label class="cover-upload">Обложка песни<input type="file" accept="image/jpeg,image/png,image/webp" data-cover-upload="${track.id}"><small>JPG, PNG или WebP, до 5 МБ</small></label><div class="editor-actions"><button type="submit">Сохранить</button><button type="button" data-cancel="${track.id}">Отмена</button></div></form>` : ""}
    </div>`;
  }).join("");
  list.querySelectorAll(".track-cover-image").forEach(img => img.addEventListener("error", () => img.remove(), { once: true }));
}
async function loadTracks() {
  const { data, error } = await supabase.from("music_tracks").select("*").order("created_at", { ascending: false });
  if (error) { adminMessage.textContent = "Не удалось загрузить библиотеку: " + error.message; return; }
  tracks = data.map(row => ({ ...row, url: publicUrl(row.storage_path) }));
  render();
}
function applySession(session) {
  isAdmin = session?.user?.app_metadata?.role === "admin";
  authStatus.textContent = isAdmin ? "Администратор" : "Гость";
  loginForm.hidden = isAdmin;
  logoutButton.hidden = !isAdmin;
  fileInput.disabled = !isAdmin;
  document.querySelector(".dropzone").classList.toggle("admin-disabled", !isAdmin);
  adminStats.hidden = !isAdmin;
  statsSection.hidden = !isAdmin;
  render();
  if (isAdmin) void loadAnalytics();
}

async function loadAnalytics() {
  if (!isAdmin) return;
  statsMessage.textContent = "Загружаю статистику…";
  const { data, error } = await supabase.from("site_events")
    .select("event_type, visitor_id, track_id, track_title, created_at")
    .order("created_at", { ascending: false })
    .limit(10000);
  if (error) {
    statsMessage.textContent = "Не удалось загрузить статистику. Проверь настройку Supabase: " + error.message;
    return;
  }
  renderAnalytics(summarizeAnalytics(data));
  statsMessage.textContent = data.length === 10000 ? "Показаны последние 10 000 событий." : "Данные обновлены.";
}

document.querySelector("#stats-refresh").addEventListener("click", () => void loadAnalytics());

async function refreshAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  applySession(session);
}
loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(loginForm);
  adminMessage.textContent = "Выполняется вход…";
  const { error } = await supabase.auth.signInWithPassword({ email: data.get("email"), password: data.get("password") });
  if (error) { adminMessage.textContent = "Ошибка входа: " + error.message; return; }
  await refreshAuth();
  await loadTracks();
  adminMessage.textContent = isAdmin ? "Вход выполнен." : "У этой учётной записи нет прав администратора.";
});
logoutButton.addEventListener("click", async () => {
  await supabase.auth.signOut();
  await refreshAuth();
  adminMessage.textContent = "Вы вышли из панели управления.";
});
function updateNowPlaying(track) {
  nowPlayingTitle.textContent = track.title;
  nowPlayingArtist.textContent = track.artist;
  const cover = getTrackCover(track);
  nowPlayingCover.dataset.cover = cover.variant;
  nowPlayingCover.innerHTML = `<span>${escapeHtml(cover.initials)}</span><img src="${publicUrl(getTrackCoverPath(track))}" alt="">`;
  nowPlayingCover.querySelector("img").addEventListener("error", event => event.currentTarget.remove(), { once: true });
  fullPlayerDownload.href = publicDownloadUrl(track);
  fullPlayerDownload.download = getDownloadFileName(track);
}
function openFullPlayer() {
  const track = tracks.find(item => item.id === activeId);
  if (!track) return;
  updateNowPlaying(track);
  nowPlaying.hidden = false;
  document.body.classList.add("player-open");
  startVisualizer();
}
function closeFullPlayer() {
  nowPlaying.hidden = true;
  document.body.classList.remove("player-open");
  cancelAnimationFrame(visualizerFrame);
  visualizerFrame = 0;
}
function setupAnalyser() {
  if (analyser) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  audioContext = new AudioContextClass();
  analyser = audioContext.createAnalyser();
  analyser.fftSize = 256;
  const source = audioContext.createMediaElementSource(audio);
  source.connect(analyser);
  analyser.connect(audioContext.destination);
}
function startVisualizer() {
  if (visualizerFrame) cancelAnimationFrame(visualizerFrame);
  try {
    setupAnalyser();
    if (audioContext?.state === "suspended") void audioContext.resume();
  } catch (error) { console.warn("Audio visualizer is unavailable:", error); }
  const canvas = visualizerCanvas;
  const ctx = canvas.getContext("2d");
  const draw = () => {
    if (nowPlaying.hidden) { visualizerFrame = 0; return; }
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const data = new Uint8Array(analyser?.frequencyBinCount || 64);
    if (analyser) analyser.getByteFrequencyData(data); else data.fill(18);
    const energy = data.reduce((sum, value) => sum + value, 0) / Math.max(1, data.length) / 255;
    const time = performance.now() / 1000;
    ctx.clearRect(0, 0, width, height);
    if (visualizerType === "orb") {
      const palette = getOrbPalette();
      const cx = width / 2, cy = height / 2;
      const baseRadius = Math.min(width * .19, height * .31);
      const radius = baseRadius * (1 + energy * .2);
      const glow = ctx.createRadialGradient(cx, cy, radius * .15, cx, cy, radius * 2.8);
      glow.addColorStop(0, palette.glow + "55");
      glow.addColorStop(.42, palette.teal + "24");
      glow.addColorStop(1, "#06142600");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Wide, slowly rotating electromagnetic rings.
      for (let ring = 0; ring < 4; ring++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(time * (ring % 2 ? -.22 : .16) + ring * .72);
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * (1.5 + ring * .2), radius * (.48 + ring * .055), 0, 0, Math.PI * 2);
        ctx.strokeStyle = [palette.cyan + "aa", palette.teal + "88", palette.mint + "66", "#1686b866"][ring];
        ctx.lineWidth = ring === 0 ? 2 : 1;
        ctx.shadowColor = palette.cyan;
        ctx.shadowBlur = 12 + energy * 18;
        ctx.stroke();
        ctx.restore();
      }

      // Radial frequency meter: each point jumps according to its own audio band.
      for (let i = 0; i < 112; i++) {
        const angle = i / 112 * Math.PI * 2 + time * .12;
        const band = data[Math.floor(i / 112 * data.length)] / 255;
        const heightBar = 5 + band * (13 + Math.min(width, height) * .085);
        const inner = radius * 1.23;
        const outer = inner + heightBar;
        const x1 = cx + Math.cos(angle) * inner;
        const y1 = cy + Math.sin(angle) * inner;
        const x2 = cx + Math.cos(angle) * outer;
        const y2 = cy + Math.sin(angle) * outer;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = i % 5 === 0 ? palette.mint : palette.cyan;
        ctx.globalAlpha = .48 + band * .52;
        ctx.lineWidth = i % 4 === 0 ? 2.5 : 1.4;
        ctx.shadowColor = palette.cyan;
        ctx.shadowBlur = 7 + band * 12;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      // Brushed-steel sphere with cool chrome reflections and a deep graphite core.
      const sphere = ctx.createRadialGradient(cx - radius * .43, cy - radius * .5, radius * .025, cx + radius * .08, cy + radius * .12, radius * 1.18);
      sphere.addColorStop(0, "#ffffff");
      sphere.addColorStop(.09, "#dce7ef");
      sphere.addColorStop(.2, "#8399a9");
      sphere.addColorStop(.32, "#f4f8fb");
      sphere.addColorStop(.43, "#657b8d");
      sphere.addColorStop(.57, "#c3d0d9");
      sphere.addColorStop(.72, "#34495b");
      sphere.addColorStop(.88, "#182a3a");
      sphere.addColorStop(1, "#080f1b");
      ctx.shadowColor = "#9eb8c8";
      ctx.shadowBlur = 38 + energy * 50;
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Fine brushed-metal grain and curved chrome bands.
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * .99, 0, Math.PI * 2);
      ctx.clip();
      for (let band = -6; band <= 6; band++) {
        const offset = band * radius * .15;
        const widthAtBand = radius * Math.sqrt(Math.max(.08, 1 - (offset / radius) ** 2));
        ctx.beginPath();
        ctx.ellipse(cx + Math.sin(time * .48 + band) * radius * .055, cy + offset, widthAtBand, radius * (.012 + energy * .018), time * .28 + band * .12, 0, Math.PI * 2);
        ctx.strokeStyle = band % 2 ? "#ffffff80" : "#172b3caa";
        ctx.lineWidth = band === 0 ? 2.4 : 1.15;
        ctx.shadowColor = "#dceaf4";
        ctx.shadowBlur = 5 + energy * 8;
        ctx.stroke();
      }
      // Rotating cool-white specular streaks give the surface a polished chrome finish.
      const shine = ctx.createLinearGradient(cx - radius, cy - radius * .55, cx + radius * .72, cy + radius * .45);
      shine.addColorStop(0, "#ffffff00");
      shine.addColorStop(.28, "#ffffff22");
      shine.addColorStop(.42, "#ffffff9c");
      shine.addColorStop(.5, "#d9f1ff18");
      shine.addColorStop(.68, "#ffffff45");
      shine.addColorStop(1, "#ffffff00");
      ctx.globalAlpha = .48 + energy * .25;
      ctx.fillStyle = shine;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.globalAlpha = 1;
      const specular = ctx.createRadialGradient(cx - radius * .42, cy - radius * .5, 1, cx - radius * .3, cy - radius * .38, radius * .62);
      specular.addColorStop(0, "#ffffffcc");
      specular.addColorStop(.24, "#e9f5ff66");
      specular.addColorStop(1, "#ffffff00");
      ctx.fillStyle = specular;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.restore();

      // Orbiting particles form a second, independent audio level display.
      for (let i = 0; i < 56; i++) {
        const bandIndex = (i * 7) % data.length;
        const band = data[bandIndex] / 255;
        const orbit = radius * (1.62 + (i % 6) * .11 + band * .22);
        const angle = time * (.18 + (i % 7) * .025) + i * 2.399;
        const x = cx + Math.cos(angle) * orbit;
        const y = cy + Math.sin(angle) * orbit * .58;
        const particleSize = 1.1 + band * 3.8;
        ctx.beginPath();
        ctx.arc(x, y, particleSize, 0, Math.PI * 2);
        ctx.fillStyle = i % 4 === 0 ? palette.mint : palette.cyan;
        ctx.globalAlpha = .38 + band * .62;
        ctx.shadowColor = palette.cyan;
        ctx.shadowBlur = 8 + band * 12;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      // Concentric shockwaves expand with the low-frequency energy.
      const bass = data.slice(0, Math.max(4, Math.floor(data.length * .18))).reduce((sum, value) => sum + value, 0) / (255 * Math.max(4, Math.floor(data.length * .18)));
      for (let wave = 0; wave < 3; wave++) {
        const phase = (time * (.32 + bass * .22) + wave / 3) % 1;
        const waveRadius = radius * (1.55 + phase * (1.25 + bass * .7));
        ctx.beginPath();
        ctx.ellipse(cx, cy, waveRadius, waveRadius * .55, 0, 0, Math.PI * 2);
        ctx.strokeStyle = palette.cyan;
        ctx.globalAlpha = (1 - phase) * (.18 + bass * .38);
        ctx.lineWidth = 1 + bass * 2;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (visualizerType === "liquid") {
      // Flowing ribbons of light respond to the low, middle and high audio bands.
      const colors = ["#35f4e6", "#1ba9dc", "#9c78ff", "#f16fc7"];
      for (let ribbon = 0; ribbon < colors.length; ribbon++) {
        const bandStart = Math.floor(ribbon / colors.length * data.length);
        const band = data.slice(bandStart, bandStart + Math.max(4, Math.floor(data.length / 4)));
        const level = band.reduce((sum, value) => sum + value, 0) / Math.max(1, band.length) / 255;
        ctx.beginPath();
        for (let point = 0; point <= 80; point++) {
          const x = point / 80 * width;
          const wave = Math.sin(point * .105 + time * (1.1 + ribbon * .17) + ribbon * 1.7);
          const detail = Math.sin(point * .27 - time * 1.4 + ribbon) *  .24;
          const y = height * (.28 + ribbon * .145) + (wave + detail) * (10 + level * height * .19);
          if (point === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = colors[ribbon];
        ctx.lineWidth = 3 + level * 7;
        ctx.globalAlpha = .48 + level * .42;
        ctx.shadowColor = colors[ribbon];
        ctx.shadowBlur = 18 + level * 25;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      const core = ctx.createRadialGradient(width / 2, height / 2, 2, width / 2, height / 2, height * .55);
      core.addColorStop(0, "#31e9df22");
      core.addColorStop(1, "#31e9df00");
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, width, height);
    } else if (visualizerType === "dancer-girl" || visualizerType === "dancer-boy") {
      // Refined full-body character illustration with natural proportions and smooth dance motion.
      const bass = data.slice(0, 12).reduce((sum, value) => sum + value, 0) / (255 * 12);
      const cx = width / 2;
      const floor = height * .91;
      const scale = Math.min(width / 330, height / 265, 1.28);
      const beat = Math.sin(time * 2.7);
      const bounce = Math.sin(time * 5.4) * (2.5 + bass * 6);
      const sway = Math.sin(time * 1.8) * 5;
      const girl = visualizerType === "dancer-girl";
      const skin = ctx.createLinearGradient(-30, 0, 25, 0);
      skin.addColorStop(0, "#a85f48");
      skin.addColorStop(.45, "#f0bd9d");
      skin.addColorStop(1, "#b9755d");
      const outfit = ctx.createLinearGradient(-35, 0, 35, 0);
      outfit.addColorStop(0, girl ? "#713f9c" : "#155a85");
      outfit.addColorStop(.5, girl ? "#d18ce8" : "#55a9c8");
      outfit.addColorStop(1, girl ? "#6b398d" : "#123d65");
      const limb = (a, b, c, d, thickness, color, highlight = "#ffffff55") => {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = color;
        ctx.lineWidth = thickness;
        ctx.beginPath();
        ctx.moveTo(a, b);
        ctx.quadraticCurveTo((a + c) / 2 + sway * .12, (b + d) / 2, c, d);
        ctx.stroke();
        ctx.strokeStyle = highlight;
        ctx.lineWidth = Math.max(1, thickness * .16);
        ctx.beginPath();
        ctx.moveTo(a - thickness * .18, b - thickness * .16);
        ctx.quadraticCurveTo((a + c) / 2, (b + d) / 2 - 2, c - thickness * .12, d - thickness * .1);
        ctx.stroke();
      };
      ctx.save();
      ctx.translate(cx, floor + bounce);
      ctx.scale(scale, scale);
      ctx.translate(0, -232);
      const halo = ctx.createRadialGradient(0, 112, 8, 0, 112, 145);
      halo.addColorStop(0, "#50e9e355");
      halo.addColorStop(1, "#50e9e300");
      ctx.fillStyle = halo;
      ctx.fillRect(-150, -15, 300, 270);

      // Back leg and shoe.
      const step = Math.sin(time * 2.7 + 1.3);
      limb(-8, 148, -27 + step * 13, 188, -38 + step * 18, 218, 13, skin);
      limb(-38 + step * 18, 218, -53 + step * 18, 220, -61 + step * 18, 216, 7, girl ? "#f0c9ed" : "#182a3b");
      // Front leg.
      limb(8, 148, 18 - step * 15, 190, 27 - step * 18, 218, 14, skin);
      limb(27 - step * 18, 218, 39 - step * 18, 221, 47 - step * 18, 216, 7, girl ? "#f0c9ed" : "#182a3b");

      // Neck and torso, with shoulders, waist and garment silhouette.
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.roundRect(-8, 30, 16, 22, 6);
      ctx.fill();
      ctx.fillStyle = outfit;
      ctx.beginPath();
      ctx.moveTo(-13, 48);
      ctx.quadraticCurveTo(-29, 48, -34, 65);
      ctx.lineTo(-25, 119);
      ctx.quadraticCurveTo(0, 130, 25, 119);
      ctx.lineTo(34, 65);
      ctx.quadraticCurveTo(28, 48, 13, 48);
      ctx.quadraticCurveTo(0, 58, -13, 48);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ffffff55";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-19, 62);
      ctx.quadraticCurveTo(0, 74, 19, 62);
      ctx.stroke();
      if (girl) {
        ctx.fillStyle = "#9c4c79";
        ctx.beginPath();
        ctx.moveTo(-24, 115);
        ctx.quadraticCurveTo(0, 128, 24, 115);
        ctx.lineTo(39, 157);
        ctx.quadraticCurveTo(0, 169, -39, 157);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#f6c7ef99";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-27, 124);
        ctx.quadraticCurveTo(0, 139, 27, 124);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#152d49";
        ctx.beginPath();
        ctx.moveTo(-24, 119);
        ctx.lineTo(24, 119);
        ctx.lineTo(19, 157);
        ctx.lineTo(-19, 157);
        ctx.closePath();
        ctx.fill();
      }

      // Arms bend naturally at the elbows and follow the rhythm.
      const armLift = Math.sin(time * 2.2) * 17;
      limb(-29, 60, -54 - armLift * .3, 82 + armLift * .35, -62 - armLift, 49 + armLift, 11, skin);
      limb(-62 - armLift, 49 + armLift, -66 - armLift, 40 + armLift, -61 - armLift, 35 + armLift, 7, skin);
      limb(29, 60, 52 + armLift * .25, 79 - armLift * .3, 61 + armLift, 45 - armLift, 11, skin);
      limb(61 + armLift, 45 - armLift, 68 + armLift, 37 - armLift, 73 + armLift, 42 - armLift, 7, skin);

      // Head, ears, facial features and hair.
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.ellipse(0, 8, 17, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#563b36";
      ctx.beginPath();
      ctx.ellipse(-6, 4, 2, 2.7, 0, 0, Math.PI * 2);
      ctx.ellipse(6, 4, 2, 2.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8f514b";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 12, 4, .15, Math.PI - .15);
      ctx.stroke();
      ctx.fillStyle = girl ? "#38233e" : "#252b35";
      ctx.beginPath();
      ctx.moveTo(-17, 3);
      ctx.quadraticCurveTo(-20, -20, 0, -17);
      ctx.quadraticCurveTo(19, -17, 17, 5);
      ctx.quadraticCurveTo(8, -5, 4, -8);
      ctx.quadraticCurveTo(-5, 0, -17, 3);
      ctx.fill();
      if (girl) {
        ctx.beginPath();
        ctx.moveTo(13, -4);
        ctx.quadraticCurveTo(34, 9 + beat * 5, 25, 35 + beat * 8);
        ctx.quadraticCurveTo(18, 43 + beat * 8, 15, 26);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-13, -2, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#e7b66d";
        ctx.fill();
      }
      ctx.restore();

      // Soft stage reflection beneath the dancer.
      ctx.globalAlpha = .38 + bass * .38;
      ctx.strokeStyle = "#9ff8ef";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, floor + 2, 43 + bass * 22, 6 + bass * 3, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    } else if (visualizerType === "wave") {
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, "#28e5ef");
      gradient.addColorStop(.5, "#9478ff");
      gradient.addColorStop(1, "#ff65c8");
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = "#6d8cff";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      for (let i = 0; i < data.length; i++) {
        const x = i / (data.length - 1) * width;
        const y = height / 2 - (data[i] / 255) * height * .42 * Math.sin(i * .22 + time * 2);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (visualizerType === "circle") {
      const radius = Math.min(width, height) * .22, cx = width / 2, cy = height / 2;
      for (let i = 0; i < 64; i++) {
        const angle = i / 64 * Math.PI * 2, length = 8 + (data[i] / 255) * Math.min(width, height) * .22;
        ctx.strokeStyle = i % 2 ? "#28e5ef" : "#b17aff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
        ctx.lineTo(cx + Math.cos(angle) * (radius + length), cy + Math.sin(angle) * (radius + length));
        ctx.stroke();
      }
    } else {
      const gap = 4, count = 48, barWidth = Math.max(2, (width - gap * (count - 1)) / count);
      for (let i = 0; i < count; i++) {
        const value = data[Math.floor(i / count * data.length)] / 255, barHeight = Math.max(3, value * height * .85);
        const gradient = ctx.createLinearGradient(0, height / 2 - barHeight / 2, 0, height / 2 + barHeight / 2);
        gradient.addColorStop(0, "#28e5ef");
        gradient.addColorStop(1, "#a477ff");
        ctx.fillStyle = gradient;
        ctx.fillRect(i * (barWidth + gap), (height - barHeight) / 2, barWidth, barHeight);
      }
    }
    visualizerFrame = requestAnimationFrame(draw);
  };
  draw();
}
async function playTrack(track, forceRestart = false) {
  if (activeId === track.id && !forceRestart) {
    if (audio.paused) audio.play(); else audio.pause();
    openFullPlayer(); return;
  }
  activeId=track.id; audio.crossOrigin="anonymous"; audio.src=track.url;
  playerTitle.textContent=track.title; playerArtist.textContent=track.artist;
  playerDownload.href=publicDownloadUrl(track); playerDownload.download=getDownloadFileName(track);
  const cover=getTrackCover(track);
  playerCover.dataset.cover=cover.variant;
  playerCover.innerHTML=`<span>${escapeHtml(cover.initials)}</span><img class="player-cover-image" src="${publicUrl(getTrackCoverPath(track))}" alt="">`;
  playerCover.querySelector("img").addEventListener("error",event=>event.currentTarget.remove(),{once:true});
  player.hidden=false; openFullPlayer();
  audio.play().catch(()=>{playerTitle.textContent="Не удалось воспроизвести файл";});
  render();
}
function playRelativeTrack(direction) {
  const currentIndex=tracks.findIndex(item=>item.id===activeId);
  if(currentIndex<0||!tracks.length)return;
  let nextIndex;
  if(direction<0) nextIndex=currentIndex>0?currentIndex-1:(repeatMode==="all"?tracks.length-1:0);
  else nextIndex=getNextTrackIndex(tracks,currentIndex,{repeatMode,shuffle:shuffleEnabled});
  if(nextIndex>=0&&tracks[nextIndex])void playTrack(tracks[nextIndex],true);
}
function updatePlaybackButtons() {
  fullPlayToggle.textContent=audio.paused?"▶":"Ⅱ"; playToggle.textContent=audio.paused?"▶":"Ⅱ";
  document.querySelector("#shuffle-toggle").classList.toggle("is-active",shuffleEnabled);
  const button=document.querySelector("#repeat-toggle");
  button.classList.toggle("is-active",repeatMode!=="off");
  const label={off:"выключен",all:"всего списка",one:"одной песни"}[repeatMode];
  button.setAttribute("aria-label","Повтор: "+label);button.title="Повтор: "+label;
}
playerDownload.addEventListener("click", () => {
  const track = tracks.find(item => item.id === activeId);
  if (track) void logAnalyticsEvent("download", track);
});

fileInput.addEventListener("change", async event => {
  const files = Array.from(event.target.files ?? []);
  if (!files.length) return;
  if (!isAdmin) {
    uploadMessage.textContent = getUploadStatusMessage({ state: "login" });
    return;
  }

  let uploadedCount = 0;
  let failedCount = 0;
  fileInput.disabled = true;
  document.querySelector(".dropzone").classList.add("is-uploading");

  try {
    for (const file of files) {
      const uploadInfo = getAudioUploadInfo(file);
      if (!uploadInfo.supported) {
        uploadMessage.textContent = getUploadStatusMessage({ state: "unsupported", fileName: file.name });
        failedCount += 1;
        continue;
      }
      if (file.size > 50 * 1024 * 1024) {
        uploadMessage.textContent = getUploadStatusMessage({ state: "too-large", fileName: file.name });
        failedCount += 1;
        continue;
      }

      uploadMessage.textContent = getUploadStatusMessage({ state: "uploading", fileName: file.name });
      const id = crypto.randomUUID();
      const title = file.name.replace(/\.[^.]+$/, "");
      const path = `${id}/${file.name.replace(/[^\w. -]/g, "_")}`;

      try {
        const { error: uploadError } = await supabase.storage.from("music").upload(path, createAudioUploadBody(file, uploadInfo.contentType), {
          contentType: uploadInfo.contentType,
          upsert: false
        });
        if (uploadError) throw uploadError;

        const metadata = createTrackMetadata({ title, artist: "Неизвестный исполнитель", duration: 0 });
        const { error: insertError } = await supabase.from("music_tracks").insert({
          title: metadata.title,
          artist: metadata.artist,
          genre: "",
          duration: 0,
          storage_path: path
        });
        if (insertError) {
          await supabase.storage.from("music").remove([path]);
          throw insertError;
        }
        uploadedCount += 1;
      } catch (error) {
        failedCount += 1;
        uploadMessage.textContent = getUploadStatusMessage({
          state: "error",
          fileName: file.name,
          error: error?.message ?? String(error)
        });
      }
    }

    await loadTracks();
    if (uploadedCount > 0) {
      uploadMessage.textContent = getUploadStatusMessage({ state: "success", count: uploadedCount });
      if (failedCount > 0) uploadMessage.textContent += ` Не удалось добавить файлов: ${failedCount}.`;
    }
  } catch (error) {
    uploadMessage.textContent = "Ошибка: " + (error?.message ?? String(error));
  } finally {
    event.target.value = "";
    fileInput.disabled = !isAdmin;
    document.querySelector(".dropzone").classList.remove("is-uploading");
  }
});
list.addEventListener("click", async event => {
  const play = event.target.closest("[data-play]");
  const edit = event.target.closest("[data-edit]");
  const remove = event.target.closest("[data-remove]");
  const cancel = event.target.closest("[data-cancel]");
  if (play) { const track = tracks.find(item => item.id === play.dataset.play); if (track) playTrack(track); }
  if (edit && isAdmin) { const track = tracks.find(item => item.id === edit.dataset.edit); if (track) { track.editing = !track.editing; render(); } }
  if (cancel) { const track = tracks.find(item => item.id === cancel.dataset.cancel); if (track) track.editing = false; render(); }
  if (remove && isAdmin) {
    const track = tracks.find(item => item.id === remove.dataset.remove);
    if (!track || !confirm(`Удалить «${track.title}»?`)) return;
    const { error } = await supabase.from("music_tracks").delete().eq("id", track.id);
    if (!error) await supabase.storage.from("music").remove([track.storage_path]);
    else adminMessage.textContent = "Ошибка удаления: " + error.message;
    if (activeId === track.id) { audio.pause(); audio.removeAttribute("src"); activeId = null; player.hidden = true; }
    await loadTracks();
  }
});

list.addEventListener("change", async event => {
  const input = event.target.closest("[data-cover-upload]");
  if (!input || !isAdmin) return;
  const file = input.files?.[0];
  const track = tracks.find(item => item.id === input.dataset.coverUpload);
  if (!file || !track) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    adminMessage.textContent = "Выбери JPG, PNG или WebP размером до 5 МБ.";
    input.value = "";
    return;
  }
  const path = getTrackCoverPath(track);
  adminMessage.textContent = `Загружаю обложку для «${track.title}»…`;
  input.disabled = true;
  const { error } = await supabase.storage.from("music").upload(path, file, {
    contentType: file.type,
    upsert: true,
    cacheControl: "3600"
  });
  input.disabled = false;
  if (error) {
    adminMessage.textContent = "Не удалось загрузить обложку: " + error.message + ". Возможно, в настройках хранилища нужно разрешить изображения JPG, PNG и WebP.";
    return;
  }
  adminMessage.textContent = `Обложка для «${track.title}» обновлена.`;
  if (activeId === track.id) {
    const cover = getTrackCover(track);
    playerCover.innerHTML = `<span>${escapeHtml(cover.initials)}</span><img class="player-cover-image" src="${publicUrl(path)}?v=${Date.now()}" alt="">`;
    playerCover.querySelector("img").addEventListener("error", event => event.currentTarget.remove(), { once: true });
  }
  render();
});

list.addEventListener("submit", async event => {
  const form = event.target.closest("[data-edit-form]");
  if (!form || !isAdmin) return;
  event.preventDefault();
  const track = tracks.find(item => item.id === form.dataset.editForm);
  if (!track) return;
  const data = new FormData(form);
  const values = { title: String(data.get("title")).trim(), artist: String(data.get("artist")).trim(), genre: String(data.get("genre")).trim() };
  const { error } = await supabase.from("music_tracks").update(values).eq("id", track.id);
  if (error) adminMessage.textContent = "Ошибка сохранения: " + error.message;
  else { Object.assign(track, values, { editing: false }); if (activeId === track.id) { playerTitle.textContent = track.title; playerArtist.textContent = track.artist; } render(); }
});
search.addEventListener("input", render);
audio.addEventListener("loadedmetadata",()=>{totalTime.textContent=formatDuration(audio.duration);fullTotalTime.textContent=formatDuration(audio.duration);fullProgress.value=0;});
audio.addEventListener("timeupdate",()=>{currentTime.textContent=formatDuration(audio.currentTime);fullCurrentTime.textContent=currentTime.textContent;progress.value=audio.duration?audio.currentTime/audio.duration*100:0;fullProgress.value=progress.value;});
audio.addEventListener("play", () => {
  updatePlaybackButtons();
  const track = tracks.find(item => item.id === activeId);
  if (track) void logAnalyticsEvent("play", track);
  render();
});
audio.addEventListener("pause",()=>{updatePlaybackButtons();render();});
audio.addEventListener("ended",()=>{
  progress.value=0;
  updatePlaybackButtons();
  if(repeatMode==="one"){audio.currentTime=0;void audio.play();}
  else playRelativeTrack(1);
});
playToggle.addEventListener("click", () => audio.paused ? audio.play() : audio.pause());
progress.addEventListener("input",()=>{if(audio.duration)audio.currentTime=Number(progress.value)/100*audio.duration;});
fullProgress.addEventListener("input",()=>{if(audio.duration)audio.currentTime=Number(fullProgress.value)/100*audio.duration;});
document.querySelector("#close-player").addEventListener("click",()=>{audio.pause();player.hidden=true;closeFullPlayer();});
document.querySelector("#now-playing-close").addEventListener("click",closeFullPlayer);
document.querySelector("#player-title").addEventListener("click",openFullPlayer);
document.querySelector("#player-cover").addEventListener("click",openFullPlayer);
document.querySelector("#full-play-toggle").addEventListener("click",()=>audio.paused?audio.play():audio.pause());
document.querySelector("#previous-track").addEventListener("click",()=>{if(audio.currentTime>3){audio.currentTime=0;return;}playRelativeTrack(-1);});
document.querySelector("#next-track").addEventListener("click",()=>playRelativeTrack(1));
document.querySelector("#shuffle-toggle").addEventListener("click",event=>{shuffleEnabled=!shuffleEnabled;event.currentTarget.classList.toggle("is-active",shuffleEnabled);});
document.querySelector("#repeat-toggle").addEventListener("click",()=>{repeatMode=({off:"all",all:"one",one:"off"})[repeatMode];updatePlaybackButtons();});
document.querySelectorAll("[data-visualizer]").forEach(button=>button.addEventListener("click",()=>{
  visualizerType=getVisualizerType(button.dataset.visualizer);
  document.querySelectorAll("[data-visualizer]").forEach(item=>item.classList.toggle("is-active",item===button));
  if(!nowPlaying.hidden)startVisualizer();
}));
document.querySelector("#player-title").style.cursor="pointer";
document.querySelector("#player-cover").style.cursor="pointer";
supabase.auth.onAuthStateChange((_event, session) => { applySession(session); });
await refreshAuth();
await loadTracks();
recordVisit();
