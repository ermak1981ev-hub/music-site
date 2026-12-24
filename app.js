import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";
import { getCatalogArtists, getCatalogTracks, formatDuration, createTrackMetadata, getAudioUploadInfo, createAudioUploadBody, getUploadStatusMessage, getTrackCover, getTrackCoverPath, getDownloadFileName, getCatalogView, getNextTrackIndex, getVisualizerType, getOrbPalette, getFavoriteTrackIds, getNextRepeatMode, getRepeatButtonPresentation, getCoverGlowSamples, getSolarProminence, shouldUseWomanSilhouetteGlow, getCatalogPlayId } from "./music.js?v=20261224-8";
import { summarizeAnalytics } from "./analytics.js?v=20261223-1";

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
const coverGlowCanvas = document.querySelector("#cover-audio-glow");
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
        <img class="track-cover-image" src="${publicUrl(getTrackCoverPath(track))}" alt="" loading="lazy">
        <button class="track-play" data-favorite-play="${escapeHtml(track.id)}" aria-label="Воспроизвести ${escapeHtml(track.title)}">▶</button>
      </div>
      <div class="track-meta"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.artist)}</span></div>
      <span class="track-duration">${formatDuration(track.duration)}</span>
      <button class="favorite-toggle is-favorite" data-favorite-remove="${escapeHtml(track.id)}" aria-label="Убрать из избранного" title="Убрать из избранного"><span class="favorite-heart" aria-hidden="true">♥</span></button>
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
        <img class="track-cover-image" src="${publicUrl(getTrackCoverPath(track))}" alt="" loading="lazy">
        <button class="track-play" data-play="${track.id}" aria-label="Воспроизвести ${escapeHtml(track.title)}">${activeId === track.id && !audio.paused ? "Ⅱ" : "▶"}</button>
      </div>
      <div class="track-meta">
        <strong>${escapeHtml(track.title)}</strong>
        <div class="track-details">
          <span class="track-artist">${escapeHtml(track.artist || "Неизвестный исполнитель")}</span>
          ${track.genre ? `<span class="track-genre">${escapeHtml(track.genre)}</span>` : ""}
        </div>
      </div>
      <span class="track-duration catalog-duration"><span class="duration-clock" aria-hidden="true">◷</span>${formatDuration(track.duration)}</span>
      <button class="favorite-toggle ${favoriteIds.has(String(track.id)) ? "is-favorite" : ""}" data-favorite="${escapeHtml(track.id)}" aria-label="${favoriteIds.has(String(track.id)) ? "Убрать из избранного" : "Добавить в избранное"}" title="${favoriteIds.has(String(track.id)) ? "Убрать из избранного" : "Добавить в избранное"}"><span class="favorite-heart" aria-hidden="true">${favoriteIds.has(String(track.id)) ? "♥" : "♡"}</span></button>
      ${isAdmin ? `<button class="edit-track" data-edit="${track.id}" aria-label="Редактировать">✎</button><button class="remove-track" data-remove="${track.id}" aria-label="Удалить">×</button>` : ""}
      ${isAdmin && track.editing ? `<form class="track-editor" data-edit-form="${track.id}"><label>Название<input name="title" maxlength="120" required value="${escapeHtml(track.title)}"></label><label>Исполнитель<input name="artist" maxlength="120" value="${escapeHtml(track.artist)}"></label><label>Жанр<input name="genre" maxlength="60" value="${escapeHtml(track.genre)}"></label><label class="cover-upload">Обложка песни<input type="file" accept="image/jpeg,image/png,image/webp" data-cover-upload="${track.id}"><small>JPG, PNG или WebP, до 5 МБ</small></label><div class="editor-actions"><button type="submit">Сохранить</button><button type="button" data-cancel="${track.id}">Отмена</button></div></form>` : ""}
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
  isAdmin = user?.app_metadata?.role === "admin";
  const nextUserId = user?.id ?? null;
  if (nextUserId !== currentUserId) {
    currentUserId = nextUserId;
    favoriteIds = new Set();
    if (currentUserId) void loadFavorites(currentUserId);
  }
  const accountStatus = document.querySelector("#account-status");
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
  loginForm.hidden = isAdmin;
  logoutButton.hidden = !isAdmin;
  fileInput.disabled = !isAdmin;
  document.querySelector("#upload").hidden = !isAdmin;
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

const signupForm = document.querySelector("#signup-form");
const userLoginForm = document.querySelector("#user-login-form");
const profileForm = document.querySelector("#profile-details-form") ?? document.querySelector("#profile-form");
const passwordUpdateForm = document.querySelector("#password-update-form");
const accountMessage = document.querySelector("#account-message");

document.addEventListener("change", event => { const toggle = event.target.closest("[data-password-toggle]"); if (!toggle) return; const input = toggle.closest("label")?.querySelector('input[type="password"], input[type="text"]'); if (input) input.type = toggle.checked ? "text" : "password"; });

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
    await refreshAuth();
    accountMessage.textContent = "Вход выполнен. Открываю личный кабинет.";
    userLoginForm.reset();
    location.href = "account.html";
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
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${location.origin}${location.pathname.replace(/[^/]*$/, "account.html")}`
  });
  accountMessage.textContent = error
    ? "Не удалось отправить письмо: " + error.message
    : "Если для этого адреса есть аккаунт, письмо со ссылкой для восстановления уже отправлено.";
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
  accountMessage.textContent = "Сохраняю профиль…";
  const currentUser = (await supabase.auth.getUser()).data.user;
  const { error } = await supabase.auth.updateUser({ data: { ...(currentUser?.user_metadata ?? {}), full_name: fullName } });
  accountMessage.textContent = error ? "Не удалось сохранить профиль: " + error.message : "Профиль обновлён.";
});

passwordUpdateForm.addEventListener("submit", async event => {
  event.preventDefault();
  const password = String(new FormData(passwordUpdateForm).get("password") ?? "");
  accountMessage.textContent = "Обновляю пароль…";
  const { error } = await supabase.auth.updateUser({ password });
  if (error) { accountMessage.textContent = "Не удалось обновить пароль: " + error.message; return; }
  passwordUpdateForm.reset();
  passwordUpdateForm.hidden = true;
  accountMessage.textContent = "Пароль успешно изменён.";
});

document.querySelector("#user-logout-button").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  accountMessage.textContent = error ? "Не удалось выйти: " + error.message : "Вы вышли из аккаунта.";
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
}
loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(loginForm);
  adminMessage.textContent = "Выполняется вход…";
  const { error } = await supabase.auth.signInWithPassword({ email: data.get("email"), password: data.get("password") });
  if (error) { adminMessage.textContent = "Ошибка входа: " + error.message; return; }
  document.documentElement.dataset.appReady = "true";
await refreshAuth();
  await loadTracks();
  adminMessage.textContent = isAdmin ? "Вход выполнен." : "У этой учётной записи нет прав администратора.";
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
  nowPlayingCover.innerHTML = `<span>${escapeHtml(cover.initials)}</span><img src="${publicUrl(getTrackCoverPath(track))}" alt="">`;
  nowPlayingCover.querySelector("img").addEventListener("error", event => event.currentTarget.remove(), { once: true });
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
function drawWomanSilhouetteGlow(ctx, width, height, samples, time) {
  const pad = 58;
  const size = Math.min(width - pad * 2, height - pad * 2);
  const scale = size / 1536;
  const ox = (width - size) / 2, oy = (height - size) / 2;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  // Hand-traced outline of the woman on the supplied square cover.
  const outline = new Path2D();
  outline.moveTo(26, 590);
  outline.bezierCurveTo(20, 574, 39, 557, 67, 560);
  outline.lineTo(179, 592);
  outline.bezierCurveTo(187, 574, 177, 548, 184, 515);
  outline.bezierCurveTo(194, 462, 239, 421, 304, 389);
  outline.bezierCurveTo(356, 361, 405, 359, 451, 379);
  outline.bezierCurveTo(486, 394, 508, 367, 538, 354);
  outline.bezierCurveTo(572, 337, 612, 350, 648, 377);
  outline.bezierCurveTo(704, 414, 758, 444, 809, 491);
  outline.bezierCurveTo(850, 529, 880, 565, 925, 585);
  outline.bezierCurveTo(1005, 580, 1080, 562, 1150, 566);
  outline.bezierCurveTo(1192, 568, 1216, 582, 1214, 602);
  outline.bezierCurveTo(1212, 624, 1179, 631, 1144, 635);
  outline.lineTo(1061, 652);
  outline.bezierCurveTo(1068, 720, 1090, 785, 1091, 858);
  outline.bezierCurveTo(1094, 945, 1060, 1034, 1030, 1115);
  outline.bezierCurveTo(1010, 1198, 1001, 1275, 963, 1328);
  outline.bezierCurveTo(933, 1372, 882, 1404, 827, 1425);
  outline.bezierCurveTo(756, 1451, 688, 1462, 610, 1451);
  outline.bezierCurveTo(514, 1444, 421, 1410, 345, 1364);
  outline.bezierCurveTo(286, 1328, 242, 1270, 222, 1209);
  outline.bezierCurveTo(205, 1153, 220, 1080, 239, 1012);
  outline.bezierCurveTo(257, 943, 267, 877, 247, 809);
  outline.bezierCurveTo(229, 752, 207, 706, 190, 677);
  outline.lineTo(104, 647);
  outline.bezierCurveTo(65, 635, 31, 620, 26, 590);
  outline.closePath();

  const average = samples.reduce((sum, value) => sum + value, 0) / Math.max(1, samples.length);
  const pulse = .68 + average * .72 + Math.max(0, Math.sin(time * 5.2)) * .18;
  ctx.globalCompositeOperation = "screen";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = "#ff6b20";
  ctx.shadowBlur = 18 + average * 42;
  ctx.strokeStyle = "#ff6b20";
  ctx.globalAlpha = Math.min(.88, .24 + average * .72) * pulse;
  ctx.lineWidth = 18 + average * 14;
  ctx.stroke(outline);
  ctx.shadowColor = "#ffb34e";
  ctx.shadowBlur = 12 + average * 28;
  ctx.strokeStyle = "#ffb34e";
  ctx.globalAlpha = Math.min(.95, .34 + average * .65) * pulse;
  ctx.lineWidth = 6 + average * 5;
  ctx.stroke(outline);
  ctx.shadowColor = "#fff0c1";
  ctx.shadowBlur = 8 + average * 18;
  ctx.strokeStyle = "#ffe4a0";
  ctx.globalAlpha = Math.min(.9, .22 + average * .7) * pulse;
  ctx.lineWidth = 2 + average * 2;
  ctx.stroke(outline);

  // Hot points along hair, hands, coat and lower silhouette respond to different bands.
  const accents = [[250,438,4],[365,377,8],[495,390,13],[620,366,18],[760,448,24],[900,576,30],[1080,575,36],[1180,602,42],[1038,1120,48],[930,1350,54],[610,1440,60],[300,1300,12],[220,950,20],[175,630,28],[80,600,36]];
  accents.forEach(([x,y,index],i) => {
    const level = samples[index] || average;
    const strength = .35 + level * .85 + Math.max(0,Math.sin(time * 6 + i * 1.7)) * .3;
    const radius = 5 + level * 12;
    const glow = ctx.createRadialGradient(x,y,0,x,y,radius * 3);
    glow.addColorStop(0,"#fff9d9");
    glow.addColorStop(.25,"#ffc05a");
    glow.addColorStop(1,"#ff6a1b00");
    ctx.fillStyle = glow;
    ctx.globalAlpha = Math.min(.9,strength);
    ctx.beginPath(); ctx.arc(x,y,radius * 3,0,Math.PI * 2); ctx.fill();
  });
  ctx.restore();
}

function drawCoverGlow(frequencyData, energy, time) {
  if (!coverGlowCanvas) return;
  const width = Math.max(1, coverGlowCanvas.clientWidth);
  const height = Math.max(1, coverGlowCanvas.clientHeight);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (coverGlowCanvas.width !== Math.round(width * ratio) || coverGlowCanvas.height !== Math.round(height * ratio)) {
    coverGlowCanvas.width = Math.round(width * ratio);
    coverGlowCanvas.height = Math.round(height * ratio);
  }
  const ctx = coverGlowCanvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // The canvas is larger than the cover. All plasma loops are drawn outside its rounded edge.
  const inset = 58;
  const left = inset, top = inset, right = width - inset, bottom = height - inset;
  const radius = Math.max(8, Math.min(22, Number.parseFloat(getComputedStyle(nowPlayingCover).borderTopLeftRadius) || 22));
  const samples = getCoverGlowSamples(frequencyData, 64);
  if (shouldUseWomanSilhouetteGlow(nowPlayingTitle.textContent)) {
    ctx.save();
    drawWomanSilhouetteGlow(ctx, width, height, samples, time);
    ctx.restore();
    return;
  }

  const average = samples.reduce((sum, value) => sum + value, 0) / Math.max(1, samples.length);

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(left, top, right - left, bottom - top, radius);
  else ctx.rect(left, top, right - left, bottom - top);
  ctx.strokeStyle = "#ffbd69";
  ctx.globalAlpha = .2 + average * .24;
  ctx.lineWidth = 2 + average * 2;
  ctx.shadowColor = "#ff7626";
  ctx.shadowBlur = 14 + average * 22;
  ctx.stroke();

  // Coronal loops: wide magnetic arcs that rise from the edge and return to it,
  // like the curved solar prominences in the user's reference image.
  const arcs = [
    { side: "top", p: .17, span: .15, sample: 5 },
    { side: "top", p: .51, span: .21, sample: 12 },
    { side: "top", p: .82, span: .14, sample: 19 },
    { side: "right", p: .34, span: .19, sample: 28 },
    { side: "right", p: .76, span: .14, sample: 35 },
    { side: "bottom", p: .23, span: .17, sample: 43 },
    { side: "bottom", p: .61, span: .22, sample: 51 },
    { side: "left", p: .42, span: .19, sample: 60 }
  ];
  arcs.forEach((arc, index) => {
    const level = samples[arc.sample] || 0;
    const pulse = .68 + Math.max(0, Math.sin(time * 3.2 + index * 1.41)) * .32;
    const flare = getSolarProminence(level, pulse, 36);
    if (flare.opacity < .075) return;

    let ax, ay, bx, by, nx, ny, tx, ty;
    const span = arc.span * (arc.side === "top" || arc.side === "bottom" ? right - left : bottom - top);
    if (arc.side === "top" || arc.side === "bottom") {
      const center = left + arc.p * (right - left);
      ax = center - span / 2; bx = center + span / 2;
      ay = by = arc.side === "top" ? top + 1 : bottom - 1;
      nx = 0; ny = arc.side === "top" ? -1 : 1; tx = 1; ty = 0;
    } else {
      const center = top + arc.p * (bottom - top);
      ay = center - span / 2; by = center + span / 2;
      ax = bx = arc.side === "left" ? left + 1 : right - 1;
      nx = arc.side === "left" ? -1 : 1; ny = 0; tx = 0; ty = 1;
    }

    const height = flare.height * (.72 + pulse * .42);
    const width = flare.width;
    const c1x = ax + nx * height * 1.35 + tx * width * .24;
    const c1y = ay + ny * height * 1.35 + ty * width * .24;
    const c2x = bx + nx * height * 1.35 - tx * width * .24;
    const c2y = by + ny * height * 1.35 - ty * width * .24;

    const path = () => {
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, bx, by);
    };
    // Broad blurred corona, a hot inner filament, and a fine golden highlight.
    path();
    ctx.strokeStyle = "#ff641f";
    ctx.lineWidth = 8 + level * 8;
    ctx.globalAlpha = flare.opacity * .2;
    ctx.shadowColor = "#ff5b19";
    ctx.shadowBlur = 20 + level * 24;
    ctx.stroke();

    path();
    ctx.strokeStyle = "#ff9b35";
    ctx.lineWidth = 3 + level * 3;
    ctx.globalAlpha = flare.opacity * .45;
    ctx.shadowColor = "#ff8a28";
    ctx.shadowBlur = 12 + level * 18;
    ctx.stroke();

    path();
    ctx.strokeStyle = "#fff0b0";
    ctx.lineWidth = 1 + level * 1.3;
    ctx.globalAlpha = flare.opacity * .7;
    ctx.shadowColor = "#ffd16b";
    ctx.shadowBlur = 8 + level * 12;
    ctx.stroke();
  });
  ctx.restore();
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
    drawCoverGlow(data, energy, time);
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
artistFilter?.addEventListener("change", render);
catalogSort?.addEventListener("change", render);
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
