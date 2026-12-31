import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isAdminUser, getPostLoginPath } from "./auth-routing.js?v=20261224-1";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";
import { getCatalogArtists, getCatalogTracks, formatDuration, createTrackMetadata, getAudioUploadInfo, createAudioUploadBody, getImageUploadInfo, getUploadStatusMessage, getTrackCover, getTrackCoverPath, getOptimizedCoverPath, getDownloadFileName, getCatalogView, getNextTrackIndex, getVisualizerType, getOrbPalette, getFavoriteTrackIds, getNextRepeatMode, getRepeatButtonPresentation, getCatalogPlayId, shouldAnimateCoverInterior, getCoverPersonMaskAlpha, getCoverAudioMotion, getCoverBeatPulse, getCoverArtworkLevels, getVersionedCoverUrl, COVER_CACHE_VERSION } from "./music.js?v=20261225-2";
import { summarizeAnalytics } from "./analytics.js?v=20261231-1";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const audio = document.querySelector("#audio");
const list = document.querySelector("#track-list");
const catalog = document.querySelector("#catalog");
const catalogTitle = document.querySelector("#catalog-title");
const catalogViewLink = document.querySelector("#catalog-view-link");
const search = document.querySelector("#search");
const artistFilter = document.querySelector("#artist-filter");
const catalogSort = document.querySelector("#catalog-sort");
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
const fullFavoriteToggle = document.querySelector("#full-favorite-toggle");
const visualizerCanvas = document.querySelector("#audio-visualizer");
const milkdropCanvas = document.querySelector("#milkdrop-visualizer");
let milkdropVisualizer = null;
let milkdropLoading = null;
let milkdropPresetKeys = [];
let milkdropPresets = null;
let milkdropPresetIndex = 0;
let milkdropLastPresetChange = 0;
let milkdropRendererWidth = 0;
let milkdropRendererHeight = 0;
let repeatMode = "off";
let shuffleEnabled = false;
let visualizerType = "orb";
let audioContext = null;
let analyser = null;
let visualizerFrame = 0;
let coverCacheVersion = COVER_CACHE_VERSION;
let coverPersonGlowCanvas = null;
let coverMaskImage = null;
let coverMaskPromise = null;
let coverAudioBeat = 0;
let coverAudioBassPrevious = 0;
const loginForm = document.querySelector("#login-form");
const logoutButton = document.querySelector("#logout-button");
const authStatus = document.querySelector("#auth-status");
const adminMessage = document.querySelector("#admin-message");
const adminStats = document.querySelector("#admin-stats");
const statsSection = document.querySelector("#stats");
const statsMessage = document.querySelector("#stats-message");
let tracks = [];
let activeId = null;
let analyticsPlayRecorded = false;
let isAdmin = false;
let currentUserId = null;
let favoriteIds = new Set();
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
window.addEventListener("hashchange", () => {
  if (isAdmin && location.hash === "#admin") location.replace("admin.html");
});
updateCatalogView();

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function publicUrl(path) {
  return supabase.storage.from("music").getPublicUrl(path).data.publicUrl;
}
function coverUrl(track) {
  const optimizedPath = getOptimizedCoverPath(track);
  const imageUrl = optimizedPath || publicUrl(getTrackCoverPath(track));
  return getVersionedCoverUrl(imageUrl, coverCacheVersion);
}
function publicDownloadUrl(track) {
  return `${publicUrl(track.storage_path)}?download=${encodeURIComponent(getDownloadFileName(track))}`;
}
function renderFavorites() {
  const favoritesList = document.querySelector("#favorites-list");
  if (!favoritesList) return;
  const favoriteTracks = tracks.filter(track => favoriteIds.has(String(track.id)));
  document.querySelector("#favorites-count").textContent = `${favoriteTracks.length} ${favoriteTracks.length === 1 ? "песня" : favoriteTracks.length < 5 ? "песни" : "песен"}`;
  const favoritesEntryCount = document.querySelector("#favorites-entry-count");
  if (favoritesEntryCount) favoritesEntryCount.textContent = `${favoriteTracks.length} ${favoriteTracks.length === 1 ? "песня" : favoriteTracks.length < 5 ? "песни" : "песен"}`;
  if (!favoriteTracks.length) {
    favoritesList.innerHTML = '<div class="empty-state"><span class="empty-icon">♡</span><h3>Пока ничего не добавлено</h3><p>Нажимай на сердечко возле песни в каталоге, и она появится здесь.</p><a href="https://ermak1981ev-hub.github.io/music-site/#catalog">Перейти в каталог ↗</a></div>';
    return;
  }
  favoritesList.innerHTML = favoriteTracks.map(track => {
    const cover = getTrackCover(track);
    return `<div class="track-row favorite-row" data-favorite-row="${escapeHtml(track.id)}">
      <div class="track-art" data-cover="${cover.variant}" data-play="${escapeHtml(track.id)}" aria-label="Открыть плеер: ${escapeHtml(track.title)}">
        <span aria-hidden="true">${escapeHtml(cover.initials)}</span>
        <img class="track-cover-image" src="${coverUrl(track)}" alt="" loading="lazy" decoding="async">
        <button type="button" class="track-play" data-favorite-play="${escapeHtml(track.id)}" aria-label="Воспроизвести ${escapeHtml(track.title)}">▶</button>
      </div>
      <div class="track-meta"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.artist)}</span></div>
      <span class="track-duration">${formatDuration(track.duration)}</span>
      <button type="button" class="favorite-toggle is-favorite" data-favorite-remove="${escapeHtml(track.id)}" aria-label="Убрать из избранного" title="Убрать из избранного"><span class="favorite-heart" aria-hidden="true">♥</span></button>
    </div>`;
  }).join("");
  favoritesList.querySelectorAll(".track-cover-image").forEach(img => img.addEventListener("error", () => img.remove(), { once: true }));
  favoritesList.onclick = event => {
    const remove = event.target.closest("[data-favorite-remove]");
    if (remove) {
      event.stopPropagation();
      void toggleFavorite(remove.dataset.favoriteRemove, false);
      return;
    }
    const row = event.target.closest("[data-favorite-row]");
    if (!row) return;
    const track = tracks.find(item => String(item.id) === row.dataset.favoriteRow);
    if (track) void playTrack(track);
  };
}

function updateArtistFilterOptions() {
  if (!artistFilter) return;
  const selected = artistFilter.value;
  artistFilter.innerHTML = '<option value="">Все исполнители</option>' + getCatalogArtists(tracks)
    .map(artist => `<option value="${escapeHtml(artist)}">${escapeHtml(artist)}</option>`).join("");
  artistFilter.value = getCatalogArtists(tracks).includes(selected) ? selected : "";
}

function render() {
  updateArtistFilterOptions();
  const visible = getCatalogTracks(tracks, {
    query: search.value,
    artist: artistFilter?.value ?? "",
    sort: catalogSort?.value ?? "recent"
  });
  document.querySelector("#track-count").textContent = `${tracks.length} ${tracks.length === 1 ? "трек" : tracks.length < 5 ? "трека" : "треков"}`;
  if (!visible.length) {
    list.innerHTML = tracks.length
      ? '<div class="empty-state"><span class="empty-icon">⌕</span><h3>Ничего не найдено</h3><p>Измени поисковый запрос или выбери другого исполнителя.</p></div>'
      : '<div class="empty-state"><span class="empty-icon">♫</span><h3>Здесь пока тихо</h3><p>В общей библиотеке пока нет композиций.</p></div>';
    renderFavorites();
    return;
  }
  list.innerHTML = visible.map(track => {
    const cover = getTrackCover(track);
    return `<div class="track-row">
      <div class="track-art" data-cover="${cover.variant}" data-play="${escapeHtml(track.id)}">
        <span aria-hidden="true">${escapeHtml(cover.initials)}</span>
        <img class="track-cover-image" src="${coverUrl(track)}" alt="" loading="lazy" decoding="async">
        <button type="button" class="track-play" data-play="${track.id}" aria-label="Воспроизвести ${escapeHtml(track.title)}">${activeId === track.id && !audio.paused ? "Ⅱ" : "▶"}</button>
      </div>
      <div class="track-meta">
        <strong>${escapeHtml(track.title)}</strong>
        <div class="track-details">
          <span class="track-artist">${escapeHtml(track.artist || "Неизвестный исполнитель")}</span>
          ${track.genre ? `<span class="track-genre">${escapeHtml(track.genre)}</span>` : ""}
        </div>
      </div>
      <span class="track-duration catalog-duration"><span class="duration-clock" aria-hidden="true">◷</span>${formatDuration(track.duration)}</span>
      <button type="button" class="favorite-toggle ${favoriteIds.has(String(track.id)) ? "is-favorite" : ""}" data-favorite="${escapeHtml(track.id)}" aria-label="${favoriteIds.has(String(track.id)) ? "Убрать из избранного" : "Добавить в избранное"}" title="${favoriteIds.has(String(track.id)) ? "Убрать из избранного" : "Добавить в избранное"}"><span class="favorite-heart" aria-hidden="true">${favoriteIds.has(String(track.id)) ? "♥" : "♡"}</span></button>
      ${isAdmin ? `<button type="button" class="edit-track" data-edit="${track.id}" aria-label="Редактировать">✎</button><button type="button" class="remove-track" data-remove="${track.id}" aria-label="Удалить">×</button>` : ""}
      ${isAdmin && track.editing ? `<form class="track-editor" data-edit-form="${track.id}"><label>Название<input name="title" maxlength="120" required value="${escapeHtml(track.title)}"></label><label>Исполнитель<input name="artist" maxlength="120" value="${escapeHtml(track.artist)}"></label><label>Жанр<input name="genre" maxlength="60" value="${escapeHtml(track.genre)}"></label><label class="cover-upload">Обложка песни<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-cover-upload="${track.id}"><small>JPG, PNG, WebP или GIF, до 5 МБ</small></label><div class="editor-actions"><button type="submit">Сохранить</button><button type="button" data-cancel="${track.id}">Отмена</button></div></form>` : ""}
    </div>`;
  }).join("");
  list.querySelectorAll(".track-cover-image").forEach(img => img.addEventListener("error", () => img.remove(), { once: true }));
  renderFavorites();
}
function showTrackLoadError(error) {
  const message = error?.message ?? String(error);
  console.error("Не удалось загрузить каталог Supabase:", error);
  document.querySelector("#track-count").textContent = "Ошибка загрузки";
  list.innerHTML = '<div class="empty-state"><span class="empty-icon">!</span><h3>Не удалось загрузить каталог</h3><p class="track-load-error"></p><p>Обнови страницу позже. Песни в базе данных не удалены.</p></div>';
  list.querySelector(".track-load-error").textContent = message;
  if (adminMessage) adminMessage.textContent = "Не удалось загрузить библиотеку: " + message;
}

async function loadTracks() {
  try {
    const { data, error } = await supabase.from("music_tracks").select("*").order("created_at", { ascending: false });
    if (error) {
      showTrackLoadError(error);
      return;
    }
    if (!Array.isArray(data)) {
      showTrackLoadError(new Error("Supabase вернул неожиданный ответ вместо списка композиций."));
      return;
    }
    tracks = data.map(row => ({ ...row, url: publicUrl(row.storage_path) }));
    render();
  } catch (error) {
    showTrackLoadError(error);
  }
}
async function loadFavorites(userId) {
  const { data, error } = await supabase.from("favorite_tracks").select("track_id").eq("user_id", userId);
  if (userId !== currentUserId) return;
  if (error) {
    document.querySelector("#account-message").textContent = "Не удалось загрузить избранное. Проверь настройку базы данных: " + error.message;
    return;
  }
  favoriteIds = getFavoriteTrackIds(data);
  render();
  updateFullFavoriteButton();
}

function applySession(session) {
  const user = session?.user ?? null;
  isAdmin = isAdminUser(user);
  const nextUserId = user?.id ?? null;
  if (nextUserId !== currentUserId) {
    currentUserId = nextUserId;
    favoriteIds = new Set();
    if (currentUserId) void loadFavorites(currentUserId);
  }
  const accountStatus = document.querySelector("#account-status");
  const userWelcome = document.querySelector("#user-welcome");
  const userDashboardEmail = document.querySelector("#user-dashboard-email");
  if (userWelcome) userWelcome.hidden = !user;
  if (userDashboardEmail) userDashboardEmail.textContent = user?.email ?? "";
  const accountAuthGrid = document.querySelector(".account-auth-grid");
  const signupForm = document.querySelector("#signup-form");
  const userLoginForm = document.querySelector("#user-login-form");
  const profileForm = document.querySelector("#profile-details-form") ?? document.querySelector("#profile-form");
const profileAvatarForm = document.querySelector("#profile-form");
  const accountEmail = document.querySelector("#account-email");
  const userLogoutButton = document.querySelector("#user-logout-button");
  const favoritesPanel = document.querySelector("#favorites-panel");
  const accountOverview = document.querySelector("#account-overview");
  accountStatus.textContent = user ? (user.app_metadata?.role === "admin" ? "Администратор" : "Вы вошли") : "Гость";
  document.querySelector("#account h2").textContent = user ? "Мой личный кабинет" : "Личный кабинет";
  accountAuthGrid.hidden = Boolean(user);
  signupForm.hidden = Boolean(user);
  userLoginForm.hidden = Boolean(user);
  document.querySelector("#password-reset-button").hidden = Boolean(user);
  if (accountOverview) accountOverview.hidden = !user;
  profileAvatarForm.hidden = !user;
  profileForm.hidden = !user;
  userLogoutButton.hidden = !user;
  favoritesPanel.hidden = true;
  passwordUpdateForm.hidden = !user;
  if (user) {
    const profileNameInput = profileForm?.querySelector('[name="full_name"]');
    if (profileNameInput) profileNameInput.value = user.user_metadata?.full_name ?? "";
    renderProfileAvatar(user.user_metadata?.avatar_url ?? "");
    accountEmail.value = user.email ?? "";
  }
  authStatus.textContent = isAdmin ? "Администратор" : "Гость";
  if (isAdmin && location.hash === "#admin") {
    location.replace("admin.html");
    return;
  }
  loginForm.hidden = isAdmin;
  logoutButton.hidden = !isAdmin;
  const dashboardLink = document.querySelector("#admin-dashboard-link");
  if (dashboardLink) dashboardLink.hidden = !isAdmin;
  fileInput.disabled = true;
  document.querySelector("#upload").hidden = true;
  document.querySelector(".dropzone").classList.add("admin-disabled");
  adminStats.hidden = true;
  statsSection.hidden = true;
  render();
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

const signupForm = document.querySelector("#signup-form");
const userLoginForm = document.querySelector("#user-login-form");
const profileForm = document.querySelector("#profile-details-form") ?? document.querySelector("#profile-form");
const passwordUpdateForm = document.querySelector("#password-update-form");
const accountMessage = document.querySelector("#account-message");

document.addEventListener("change", event => { const toggle = event.target.closest("[data-password-toggle]"); if (!toggle) return; const input = toggle.closest(".account-form")?.querySelector('input[name="password"]'); if (input) input.type = toggle.checked ? "text" : "password"; });

signupForm.addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(signupForm);
  accountMessage.textContent = "Создаю аккаунт…";
  const submitButton = signupForm.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    const { data: result, error } = await supabase.auth.signUp({
      email: String(data.get("email")).trim(),
      password: String(data.get("password")),
      options: {
        data: { full_name: String(data.get("full_name") ?? "").trim() },
        emailRedirectTo: `${location.origin}${location.pathname.replace(/[^/]*$/, "account.html")}`
      }
    });
    if (error) { accountMessage.textContent = "Не удалось зарегистрироваться: " + error.message; return; }
    if (result.session) {
      accountMessage.textContent = "Аккаунт создан. Добро пожаловать!";
      signupForm.reset();
      await refreshAuth();
    } else {
      accountMessage.textContent = "Запрос регистрации принят. Проверь почту и подтверди адрес. Если письмо не пришло, проверим настройки отправки.";
    }
  } catch (error) {
    accountMessage.textContent = "Ошибка регистрации: " + (error?.message ?? String(error));
  } finally {
    submitButton.disabled = false;
  }
});

userLoginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(userLoginForm);
  accountMessage.textContent = "Выполняется вход…";
  const submitButton = userLoginForm.querySelector('[type="submit"]');
  submitButton.disabled = true;
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: String(data.get("email")).trim(),
      password: String(data.get("password"))
    });
    if (error) {
      accountMessage.textContent = error.message === "Email not confirmed"
        ? "Вход не выполнен: адрес ещё не подтверждён в Supabase. Проверь статус пользователя в Authentication → Users."
        : "Ошибка входа: " + error.message;
      return;
    }
    const user = await refreshAuth();
    accountMessage.textContent = "Вход выполнен. Открываю личный кабинет.";
    userLoginForm.reset();
    location.href = getPostLoginPath(user);
  } catch (error) {
    accountMessage.textContent = "Ошибка входа: " + (error?.message ?? String(error));
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#password-reset-button").addEventListener("click", async () => {
  const email = String(userLoginForm.elements.email.value || signupForm.elements.email.value).trim();
  if (!email) {
    accountMessage.textContent = "Сначала укажи email в форме входа или регистрации.";
    return;
  }
  accountMessage.textContent = "Отправляю ссылку для восстановления…";
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}${location.pathname.replace(/[^/]*$/, "account.html")}`
    });
    accountMessage.textContent = error
      ? "Не удалось отправить письмо: " + error.message
      : "Если для этого адреса есть аккаунт, письмо со ссылкой для восстановления уже отправлено.";
  } catch (error) {
    accountMessage.textContent = "Не удалось отправить письмо: " + (error?.message ?? String(error));
  }
});


function renderProfileAvatar(url) {
  const image = document.querySelector("#profile-avatar-image");
  const fallback = document.querySelector("#profile-avatar-fallback");
  if (!image || !fallback) return;
  image.hidden = !url;
  fallback.hidden = Boolean(url);
  if (url) {
    image.src = url;
    image.onerror = () => { image.hidden = true; fallback.hidden = false; };
  } else image.removeAttribute("src");
}

document.querySelector("#profile-avatar-file")?.addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file || !currentUserId) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    accountMessage.textContent = "Выбери JPG, PNG или WebP размером до 5 МБ.";
    event.target.value = "";
    return;
  }
  const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" })[file.type];
  const path = `${currentUserId}/avatar.${extension}`;
  accountMessage.textContent = "Загружаю фотографию…";
  event.target.disabled = true;
  try {
    const { error: uploadError } = await supabase.storage.from("avatars").upload(path, file, {
      upsert: true, contentType: file.type, cacheControl: "3600"
    });
    if (uploadError) throw uploadError;
    const avatarUrl = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl + `?v=${Date.now()}`;
    const currentUser = (await supabase.auth.getUser()).data.user;
    const { data: updated, error: updateError } = await supabase.auth.updateUser({
      data: { ...(currentUser?.user_metadata ?? {}), avatar_url: avatarUrl }
    });
    if (updateError) throw updateError;
    renderProfileAvatar(updated.user?.user_metadata?.avatar_url ?? avatarUrl);
    accountMessage.textContent = "Фотография профиля обновлена.";
  } catch (error) {
    accountMessage.textContent = "Не удалось загрузить фотографию: " + (error?.message ?? String(error)) + ". Проверь настройку хранилища avatars.";
  } finally {
    event.target.disabled = false;
    event.target.value = "";
  }
});

profileForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const fullName = String(new FormData(profileForm).get("full_name") ?? "").trim();
  const submitButton = profileForm.querySelector('[type="submit"]');
  accountMessage.textContent = "Сохраняю профиль…";
  if (submitButton) submitButton.disabled = true;
  try {
    const currentUser = (await supabase.auth.getUser()).data.user;
    const { error } = await supabase.auth.updateUser({ data: { ...(currentUser?.user_metadata ?? {}), full_name: fullName } });
    accountMessage.textContent = error ? "Не удалось сохранить профиль: " + error.message : "Профиль обновлён.";
  } catch (error) {
    accountMessage.textContent = "Не удалось сохранить профиль: " + (error?.message ?? String(error));
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});

passwordUpdateForm.addEventListener("submit", async event => {
  event.preventDefault();
  const password = String(new FormData(passwordUpdateForm).get("password") ?? "");
  const submitButton = passwordUpdateForm.querySelector('[type="submit"]');
  accountMessage.textContent = "Обновляю пароль…";
  if (submitButton) submitButton.disabled = true;
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      accountMessage.textContent = "Не удалось обновить пароль: " + error.message;
      return;
    }
    passwordUpdateForm.reset();
    passwordUpdateForm.hidden = true;
    accountMessage.textContent = "Пароль успешно изменён.";
  } catch (error) {
    accountMessage.textContent = "Не удалось обновить пароль: " + (error?.message ?? String(error));
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});

document.querySelector("#user-logout-button").addEventListener("click", async event => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const { error } = await supabase.auth.signOut();
    accountMessage.textContent = error ? "Не удалось выйти: " + error.message : "Вы вышли из аккаунта.";
  } catch (error) {
    accountMessage.textContent = "Не удалось выйти: " + (error?.message ?? String(error));
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#open-favorites")?.addEventListener("click", () => {
  document.querySelector("#account-overview").hidden = true;
  document.querySelector("#favorites-panel").hidden = false;
  document.querySelector("#account h2").textContent = "Избранные песни";
  document.querySelector("#favorites-panel").scrollIntoView({ behavior: "smooth", block: "start" });
});
document.querySelector("#back-to-account")?.addEventListener("click", () => {
  document.querySelector("#favorites-panel").hidden = true;
  document.querySelector("#account-overview").hidden = false;
  document.querySelector("#account h2").textContent = "Мой личный кабинет";
  document.querySelector("#account").scrollIntoView({ behavior: "smooth", block: "start" });
});

async function toggleFavorite(trackId, shouldAdd) {
  if (!currentUserId) {
    accountMessage.textContent = "Чтобы собирать избранное, войди или зарегистрируйся.";
    location.href = "account.html";
    return;
  }
  const id = String(trackId);
  if (shouldAdd) {
    const { error } = await supabase.from("favorite_tracks").insert({ user_id: currentUserId, track_id: id });
    if (error && error.code !== "23505") {
      accountMessage.textContent = "Не удалось добавить песню: " + error.message;
      return;
    }
    favoriteIds.add(id);
  } else {
    const { error } = await supabase.from("favorite_tracks").delete().eq("user_id", currentUserId).eq("track_id", id);
    if (error) {
      accountMessage.textContent = "Не удалось убрать песню: " + error.message;
      return;
    }
    favoriteIds.delete(id);
  }
  render();
  updateFullFavoriteButton();
}


async function refreshAuth() {
  const { data: { session } } = await supabase.auth.getSession();
  applySession(session);
  return session?.user ?? null;
}
loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(loginForm);
  adminMessage.textContent = "Выполняется вход…";
  const { error } = await supabase.auth.signInWithPassword({ email: data.get("email"), password: data.get("password") });
  if (error) { adminMessage.textContent = "Ошибка входа: " + error.message; return; }
  document.documentElement.dataset.appReady = "true";
  const user = await refreshAuth();
  if (!isAdmin) {
    adminMessage.textContent = "У этой учётной записи нет прав администратора.";
    return;
  }
  location.href = getPostLoginPath(user);
});
logoutButton.addEventListener("click", async () => {
  await supabase.auth.signOut();
  await refreshAuth();
  adminMessage.textContent = "Вы вышли из панели управления.";
});
function updateFullFavoriteButton() {
  if (!fullFavoriteToggle) return;
  const isFavorite = activeId != null && favoriteIds.has(String(activeId));
  fullFavoriteToggle.textContent = isFavorite ? "♥ В избранном" : "♡ В избранное";
  fullFavoriteToggle.classList.toggle("is-favorite", isFavorite);
  fullFavoriteToggle.setAttribute("aria-pressed", String(isFavorite));
  fullFavoriteToggle.setAttribute("aria-label", isFavorite ? "Убрать из избранного" : "Добавить в избранное");
  fullFavoriteToggle.title = isFavorite ? "Убрать из избранного" : "Добавить в избранное";
}

function updateNowPlaying(track) {
  nowPlayingTitle.textContent = track.title;
  nowPlayingArtist.textContent = track.artist;
  const cover = getTrackCover(track);
  nowPlayingCover.dataset.cover = cover.variant;
  coverPersonGlowCanvas = null;
  coverMaskImage = null;
  coverMaskPromise = null;
  coverAudioBeat = 0;
  coverAudioBassPrevious = 0;
  nowPlayingCover.innerHTML = `<span>${escapeHtml(cover.initials)}</span><img src="${coverUrl(track)}" alt="">${shouldAnimateCoverInterior(track.title) ? '<canvas class="cover-interior-visual" id="cover-interior-visual" aria-hidden="true"></canvas>' : ""}`;
  const coverImage = nowPlayingCover.querySelector("img");
  coverImage.addEventListener("load", () => { if (shouldAnimateCoverInterior(track.title)) void prepareCoverPersonMask(); }, { once: true });
  coverImage.addEventListener("error", event => event.currentTarget.remove(), { once: true });
  if (coverImage.complete && coverImage.naturalWidth && shouldAnimateCoverInterior(track.title)) void prepareCoverPersonMask();
  fullPlayerDownload.href = publicDownloadUrl(track);
  fullPlayerDownload.download = getDownloadFileName(track);
  updateFullFavoriteButton();
}
function openFullPlayer() {
  const track = tracks.find(item => item.id === activeId);
  if (!track) return;
  updateNowPlaying(track);
  nowPlaying.dataset.visualizer = visualizerType;
  nowPlaying.classList.toggle("milkdrop-active", visualizerType === "milkdrop");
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
async function ensureMilkdropVisualizer() {
  if (milkdropVisualizer) return milkdropVisualizer;
  if (milkdropLoading) return milkdropLoading;
  milkdropLoading = (async () => {
    setupAnalyser();
    if (!audioContext || !analyser || !milkdropCanvas) throw new Error("Web Audio API недоступен.");
    const [engineModule, presetsModule] = await Promise.all([
      import("https://esm.sh/butterchurn@3.0.0-beta.5"),
      import("https://esm.sh/butterchurn-presets@3.0.0-beta.4")
    ]);
    const engine = engineModule.default ?? engineModule;
    const presetApi = presetsModule.default ?? presetsModule;
    const presets = presetApi.getPresets ? presetApi.getPresets() : presetApi;
    milkdropPresets = presets;
    milkdropPresetKeys = Object.keys(presets || {});
    if (!milkdropPresetKeys.length) throw new Error("Не удалось загрузить набор MilkDrop-пресетов.");
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const instance = engine.createVisualizer(audioContext, milkdropCanvas, {
      width: Math.max(1, Math.round(milkdropCanvas.clientWidth * ratio)),
      height: Math.max(1, Math.round(milkdropCanvas.clientHeight * ratio)),
      pixelRatio: ratio,
      textureRatio: 1
    });
    instance.connectAudio(analyser);
    milkdropPresetIndex = Math.floor(Math.random() * milkdropPresetKeys.length);
    instance.loadPreset(presets[milkdropPresetKeys[milkdropPresetIndex]], 1.8);
    milkdropVisualizer = instance;
    milkdropRendererWidth = Math.max(1, Math.round(milkdropCanvas.clientWidth * ratio));
    milkdropRendererHeight = Math.max(1, Math.round(milkdropCanvas.clientHeight * ratio));
    milkdropLastPresetChange = performance.now();
    milkdropCanvas.dataset.ready = "true";
    return milkdropVisualizer;
  })().catch(error => {
    milkdropLoading = null;
    milkdropCanvas.dataset.error = error?.message || "Не удалось запустить MilkDrop.";
    const hint = document.querySelector(".visualizer-hint");
    if (hint) hint.textContent = "MilkDrop не запустился: " + milkdropCanvas.dataset.error;
    console.error("MilkDrop visualizer is unavailable:", error);
    throw error;
  });
  return milkdropLoading;
}
function cycleMilkdropPreset() {
  if (!milkdropVisualizer || !milkdropPresetKeys.length) return;
  milkdropPresetIndex = (milkdropPresetIndex + 1) % milkdropPresetKeys.length;
  milkdropVisualizer.loadPreset(milkdropPresets[milkdropPresetKeys[milkdropPresetIndex]], 2.5);
  milkdropLastPresetChange = performance.now();
}
async function prepareCoverPersonMask() {
  const image = nowPlayingCover.querySelector("img");
  if (!image || !image.complete || !image.naturalWidth || !shouldAnimateCoverInterior(nowPlayingTitle.textContent)) return;
  if (coverMaskImage === image || coverMaskPromise) return coverMaskPromise;
  coverMaskImage = image;
  coverPersonGlowCanvas = null;
  coverMaskPromise = (async () => {
    try {
      const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm");
      const segmenter = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite",
          delegate: "CPU"
        },
        runningMode: "IMAGE",
        outputCategoryMask: true,
        outputConfidenceMasks: false
      });
      try {
        if (image !== nowPlayingCover.querySelector("img")) return;
        const result = segmenter.segment(image);
        const mask = result.categoryMask;
        if (!mask) return;
        const alpha = getCoverPersonMaskAlpha(mask.getAsUint8Array());
        const maskCanvas = document.createElement("canvas");
        maskCanvas.width = mask.width;
        maskCanvas.height = mask.height;
        const maskContext = maskCanvas.getContext("2d");
        const pixels = new ImageData(mask.width, mask.height);
        for (let i = 0; i < alpha.length; i++) {
          const offset = i * 4;
          pixels.data[offset] = 255;
          pixels.data[offset + 1] = 174;
          pixels.data[offset + 2] = 104;
          pixels.data[offset + 3] = alpha[i];
        }
        maskContext.putImageData(pixels, 0, 0);
        if (image === nowPlayingCover.querySelector("img")) coverPersonGlowCanvas = maskCanvas;
        mask.close?.();
      } finally {
        segmenter.close?.();
      }
    } catch (error) {
      console.warn("Person segmentation is unavailable; keeping the original cover animation:", error);
    } finally {
      coverMaskPromise = null;
    }
  })();
  return coverMaskPromise;
}

function drawCoverInteriorAnimation(frequencyData, time) {
  const canvas = nowPlayingCover.querySelector("#cover-interior-visual");
  if (!canvas) return;
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (!coverPersonGlowCanvas) void prepareCoverPersonMask();
  const motion = getCoverAudioMotion(frequencyData);
  const bass = motion.bass;
  const mids = motion.mids;
  const highs = motion.highs;
  coverAudioBeat = getCoverBeatPulse(bass, coverAudioBassPrevious, coverAudioBeat);
  coverAudioBassPrevious = bass;
  const beat = Math.max(coverAudioBeat, motion.beat * .28);
  const artwork = getCoverArtworkLevels({ ...motion, beat });

  // Audio-lit contours trace the large central bird and nearby wings inside the artwork.
  const birdPoints = [
    { x: .55, y: .17, power: artwork.centralBird, radius: .17 },
    { x: .20, y: .19, power: artwork.sideBirds, radius: .085 },
    { x: .79, y: .16, power: artwork.sideBirds, radius: .095 },
    { x: .76, y: .34, power: artwork.sideBirds, radius: .075 },
    { x: .89, y: .40, power: artwork.sideBirds, radius: .07 }
  ];
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  birdPoints.forEach((bird, index) => {
    const x = width * bird.x;
    const y = height * bird.y;
    const radius = width * bird.radius * (1 + bird.power * .32);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(255, 190, 125, ${.035 + bird.power * (index === 0 ? .34 : .22)})`);
    glow.addColorStop(.48, `rgba(255, 120, 66, ${.018 + bird.power * .12})`);
    glow.addColorStop(1, "rgba(255, 100, 40, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  });

  // Two fine, curved highlights follow the main bird's outstretched wings.
  const wingPower = artwork.centralBird;
  ctx.lineCap = "round";
  ctx.lineWidth = 1 + wingPower * 2.2;
  ctx.strokeStyle = `rgba(255, 205, 157, ${.06 + wingPower * .48})`;
  ctx.shadowColor = "#ff9c62";
  ctx.shadowBlur = 5 + wingPower * 17;
  ctx.beginPath();
  ctx.moveTo(width * .49, height * .19);
  ctx.bezierCurveTo(width * .43, height * .12, width * .39, height * .045, width * .34, height * .018);
  ctx.moveTo(width * .57, height * .18);
  ctx.bezierCurveTo(width * .63, height * .15, width * .69, height * .14, width * .75, height * .17);
  ctx.stroke();
  ctx.restore();

  // A soft audio shimmer follows the hair silhouette without obscuring the face.
  const hairX = width * .49, hairY = height * .43;
  const hairRadius = width * (.15 + artwork.hairGlow * .055);
  const hairGlow = ctx.createRadialGradient(hairX, hairY, hairRadius * .12, hairX, hairY, hairRadius);
  hairGlow.addColorStop(0, `rgba(255, 177, 112, ${.025 + artwork.hairGlow * .15})`);
  hairGlow.addColorStop(1, "rgba(255, 120, 60, 0)");
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = hairGlow;
  ctx.fillRect(hairX - hairRadius, hairY - hairRadius, hairRadius * 2, hairRadius * 2);
  ctx.restore();

  // The one-time person mask adds a soft audio-reactive halo without moving the source artwork.
  if (coverPersonGlowCanvas) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = .12 + highs * .14 + beat * .10;
    ctx.filter = `blur(${Math.max(7, width * .012)}px)`;
    ctx.drawImage(coverPersonGlowCanvas, 0, 0, width, height);
    ctx.filter = "none";
    ctx.restore();
  }

  // A bass-driven warm pulse blooms behind the figure, not around the cover frame.
  const pulseX = width * .5, pulseY = height * .57;
  const pulseRadius = width * (.16 + beat * .11);
  const pulseGlow = ctx.createRadialGradient(pulseX, pulseY, pulseRadius * .08, pulseX, pulseY, pulseRadius);
  pulseGlow.addColorStop(0, `rgba(255, 196, 126, ${.05 + beat * .22 + mids * .06})`);
  pulseGlow.addColorStop(.58, `rgba(255, 117, 58, ${.025 + beat * .10})`);
  pulseGlow.addColorStop(1, "rgba(255, 90, 20, 0)");
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = pulseGlow;
  ctx.fillRect(pulseX - pulseRadius, pulseY - pulseRadius, pulseRadius * 2, pulseRadius * 2);
  ctx.restore();

  // Warm light blooms stay inside the artwork and gently illuminate the hair and shoulders.
  ctx.globalCompositeOperation = "screen";
  const blooms = [
    { x: .34, y: .39, power: highs, radius: .22 },
    { x: .68, y: .43, power: mids, radius: .19 },
    { x: .50, y: .68, power: bass, radius: .25 }
  ];
  blooms.forEach((b, i) => {
    const pulse = .22 + .30 * Math.max(0, Math.sin(time * (2.2 + i * .6) + i * 1.8)) + beat * .48;
    const r = width * b.radius * (.72 + b.power * 1.25);
    const gradient = ctx.createRadialGradient(width*b.x,height*b.y,0,width*b.x,height*b.y,r);
    gradient.addColorStop(0, `rgba(255, 184, 91, ${.12 + b.power * .30 * pulse})`);
    gradient.addColorStop(.42, `rgba(255, 111, 42, ${.06 + b.power * .14 * pulse})`);
    gradient.addColorStop(1, "rgba(255, 90, 20, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(width*b.x-r,height*b.y-r,r*2,r*2);
  });

  // Tiny glowing feather-like flecks drift through the existing birds and around the figure.
  const motes = [
    [.16,.34,.7],[.23,.28,.9],[.31,.32,1.1],[.40,.25,.8],[.58,.28,1.2],
    [.70,.32,.9],[.79,.39,.8],[.22,.53,1.1],[.33,.60,.8],[.68,.59,1.0],
    [.78,.67,.7],[.39,.76,.8],[.59,.80,1.1],[.47,.48,.7],[.56,.52,.8],[.27,.72,.7]
  ];
  motes.forEach(([px,py,s],i) => {
    const band = frequencyData[(i*3+8) % Math.max(1,frequencyData.length)] / 255;
    const drift = (time * (.018 + band * .05 + beat * .065) * (i%2 ? 1 : -1));
    const x = ((px + Math.sin(time*.7+i*2.1)*.012 + 1) % 1) * width;
    const y = ((py - drift + 1) % 1) * height;
    const flicker = .18 + band * .38 + artwork.featherSpark * .42 + .12 * Math.max(0,Math.sin(time*4+i*1.7));
    const radius = (1.2 + band*2.2 + artwork.featherSpark*3.2) * s;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(Math.sin(time*1.3+i)*.8);
    ctx.globalAlpha = flicker;
    ctx.shadowColor = "#ff9b45";
    ctx.shadowBlur = 7 + band*13 + beat*12;
    ctx.fillStyle = i%3===0 ? "#fff0bd" : "#ffad55";
    ctx.beginPath();
    ctx.ellipse(0,0,radius*.55,radius*1.8,0,0,Math.PI*2);
    ctx.fill();
    ctx.restore();
  });
}
function startVisualizer() {
  if (visualizerFrame) cancelAnimationFrame(visualizerFrame);
  try {
    setupAnalyser();
    if (audioContext?.state === "suspended") void audioContext.resume();
  } catch (error) { console.warn("Audio visualizer is unavailable:", error); }
  const canvas = visualizerType === "milkdrop" ? milkdropCanvas : visualizerCanvas;
  if (!canvas) return;
  const ctx = visualizerType === "milkdrop" ? null : visualizerCanvas.getContext("2d");
  if (visualizerType === "milkdrop") void ensureMilkdropVisualizer().catch(() => {});
  const draw = () => {
    if (nowPlaying.hidden) { visualizerFrame = 0; return; }
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    if (ctx) ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const data = new Uint8Array(analyser?.frequencyBinCount || 64);
    if (analyser) analyser.getByteFrequencyData(data); else data.fill(18);
    const energy = data.reduce((sum, value) => sum + value, 0) / Math.max(1, data.length) / 255;
    const time = performance.now() / 1000;
    if (shouldAnimateCoverInterior(nowPlayingTitle.textContent)) drawCoverInteriorAnimation(data, time);
    if (visualizerType === "milkdrop") {
      if (milkdropVisualizer) {
        const targetWidth = Math.round(width * ratio), targetHeight = Math.round(height * ratio);
        if (targetWidth !== milkdropRendererWidth || targetHeight !== milkdropRendererHeight) {
          milkdropVisualizer.setRendererSize(targetWidth, targetHeight);
          milkdropRendererWidth = targetWidth;
          milkdropRendererHeight = targetHeight;
        }
        milkdropVisualizer.render();
        if (time * 1000 - milkdropLastPresetChange > 18000) cycleMilkdropPreset();
      }
      visualizerFrame = requestAnimationFrame(draw);
      return;
    }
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
  activeId=track.id; analyticsPlayRecorded = false; audio.crossOrigin="anonymous"; audio.src=track.url;
  playerTitle.textContent=track.title; playerArtist.textContent=track.artist;
  playerDownload.href=publicDownloadUrl(track); playerDownload.download=getDownloadFileName(track);
  const cover=getTrackCover(track);
  playerCover.dataset.cover=cover.variant;
  playerCover.innerHTML=`<span>${escapeHtml(cover.initials)}</span><img class="player-cover-image" src="${coverUrl(track)}" alt="">`;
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
  const shuffleButton = document.querySelector("#shuffle-toggle");
  shuffleButton.classList.toggle("is-active",shuffleEnabled);
  shuffleButton.setAttribute("aria-pressed", String(shuffleEnabled));
  shuffleButton.title = shuffleEnabled ? "Случайный порядок включён" : "Случайный порядок выключен";
  const button=document.querySelector("#repeat-toggle");
  button.classList.toggle("is-active",repeatMode!=="off");
  button.setAttribute("aria-pressed", String(repeatMode !== "off"));
  const repeatPresentation = getRepeatButtonPresentation(repeatMode);
  button.textContent = repeatPresentation.symbol;
  button.setAttribute("aria-label","Повтор: "+repeatPresentation.label);
  button.title = "Повтор: " + repeatPresentation.label;
}
playerDownload.addEventListener("click", () => {
  const track = tracks.find(item => item.id === activeId);
  if (track) void logAnalyticsEvent("download", track);
});
fullPlayerDownload.addEventListener("click", () => {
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
  const playId = getCatalogPlayId(event.target);
  const edit = event.target.closest("[data-edit]");
  const remove = event.target.closest("[data-remove]");
  const favorite = event.target.closest("[data-favorite]");
  const cancel = event.target.closest("[data-cancel]");
  if (favorite) await toggleFavorite(favorite.dataset.favorite, !favoriteIds.has(favorite.dataset.favorite));
  if (playId) { const track = tracks.find(item => String(item.id) === String(playId)); if (track) void playTrack(track); }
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
  const imageInfo = getImageUploadInfo(file);
  if (!imageInfo.supported || file.size > 5 * 1024 * 1024) {
    adminMessage.textContent = "Выбери JPG, PNG, WebP или GIF размером до 5 МБ.";
    input.value = "";
    return;
  }
  const path = getTrackCoverPath(track);
  adminMessage.textContent = `Загружаю обложку для «${track.title}»…`;
  input.disabled = true;
  const { error } = await supabase.storage.from("music").upload(path, file, {
    contentType: imageInfo.contentType,
    upsert: true,
    cacheControl: "3600"
  });
  input.disabled = false;
  if (error) {
    adminMessage.textContent = "Не удалось загрузить обложку: " + error.message + ". Возможно, в настройках хранилища нужно разрешить изображения JPG, PNG, WebP и GIF.";
    return;
  }
  coverCacheVersion = Date.now();
  adminMessage.textContent = `Обложка для «${track.title}» обновлена.`;
  if (activeId === track.id) {
    const cover = getTrackCover(track);
    playerCover.innerHTML = `<span>${escapeHtml(cover.initials)}</span><img class="player-cover-image" src="${coverUrl(track)}" alt="">`;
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
artistFilter?.addEventListener("change", render);
catalogSort?.addEventListener("change", render);
audio.addEventListener("loadedmetadata",()=>{totalTime.textContent=formatDuration(audio.duration);fullTotalTime.textContent=formatDuration(audio.duration);fullProgress.value=0;});
audio.addEventListener("timeupdate",()=>{currentTime.textContent=formatDuration(audio.currentTime);fullCurrentTime.textContent=currentTime.textContent;progress.value=audio.duration?audio.currentTime/audio.duration*100:0;fullProgress.value=progress.value;});
audio.addEventListener("play", () => {
  updatePlaybackButtons();
  const track = tracks.find(item => item.id === activeId);
  if (track && !analyticsPlayRecorded) {
    analyticsPlayRecorded = true;
    void logAnalyticsEvent("play", track);
  }
  render();
});
audio.addEventListener("pause",()=>{updatePlaybackButtons();render();});
audio.addEventListener("ended",()=>{
  analyticsPlayRecorded = false;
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
document.querySelector("#shuffle-toggle").addEventListener("click",()=>{shuffleEnabled=!shuffleEnabled;updatePlaybackButtons();});
document.querySelector("#repeat-toggle").addEventListener("click",()=>{repeatMode=getNextRepeatMode(repeatMode);updatePlaybackButtons();});
fullFavoriteToggle.addEventListener("click", () => {
  if (activeId == null) return;
  void toggleFavorite(activeId, !favoriteIds.has(String(activeId)));
});
document.querySelectorAll("[data-visualizer]").forEach(button=>button.addEventListener("click",()=>{
  visualizerType=getVisualizerType(button.dataset.visualizer);
  nowPlaying.dataset.visualizer = visualizerType;
  nowPlaying.classList.toggle("milkdrop-active", visualizerType === "milkdrop");
  document.querySelectorAll("[data-visualizer]").forEach(item=>item.classList.toggle("is-active",item===button));
  if(!nowPlaying.hidden)startVisualizer();
}));
document.querySelector("#player-title").style.cursor="pointer";
document.querySelector("#player-cover").style.cursor="pointer";
supabase.auth.onAuthStateChange((event, session) => {
  applySession(session);
  if (event === "PASSWORD_RECOVERY") {
    passwordUpdateForm.hidden = false;
    accountMessage.textContent = "Установи новый пароль для своего аккаунта.";
    location.hash = "#account";
  }
});
updatePlaybackButtons();
// Signal that the module loaded and its event handlers are ready.
document.documentElement.dataset.appReady = "true";
try {
  await refreshAuth();
} catch (error) {
  console.error("Не удалось восстановить сессию пользователя:", error);
  if (adminMessage) adminMessage.textContent = "Не удалось проверить вход: " + (error?.message ?? String(error));
}
await loadTracks();
recordVisit();
