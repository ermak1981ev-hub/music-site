import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";
import { filterTracks, formatDuration, createTrackMetadata, getAudioUploadInfo } from "./music.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const audio = document.querySelector("#audio");
const list = document.querySelector("#track-list");
const search = document.querySelector("#search");
const fileInput = document.querySelector("#audio-files");
const player = document.querySelector("#player");
const playToggle = document.querySelector("#play-toggle");
const progress = document.querySelector("#progress");
const currentTime = document.querySelector("#current-time");
const totalTime = document.querySelector("#total-time");
const playerTitle = document.querySelector("#player-title");
const playerArtist = document.querySelector("#player-artist");
const loginForm = document.querySelector("#login-form");
const logoutButton = document.querySelector("#logout-button");
const authStatus = document.querySelector("#auth-status");
const adminMessage = document.querySelector("#admin-message");
let tracks = [];
let activeId = null;
let isAdmin = false;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function publicUrl(path) {
  return supabase.storage.from("music").getPublicUrl(path).data.publicUrl;
}
function render() {
  const visible = filterTracks(tracks, search.value);
  document.querySelector("#track-count").textContent = `${tracks.length} ${tracks.length === 1 ? "трек" : tracks.length < 5 ? "трека" : "треков"}`;
  if (!visible.length) {
    list.innerHTML = '<div class="empty-state"><span class="empty-icon">♫</span><h3>Здесь пока тихо</h3><p>В общей библиотеке пока нет композиций.</p></div>';
    return;
  }
  list.innerHTML = visible.map(track => `<div class="track-row">
    <button class="track-play" data-play="${track.id}" aria-label="Воспроизвести ${escapeHtml(track.title)}">${activeId === track.id && !audio.paused ? "Ⅱ" : "▶"}</button>
    <div class="track-meta"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.artist)}${track.genre ? " · " + escapeHtml(track.genre) : ""}</span></div>
    <span class="track-duration">${formatDuration(track.duration)}</span>
    ${isAdmin ? `<button class="edit-track" data-edit="${track.id}" aria-label="Редактировать">✎</button><button class="remove-track" data-remove="${track.id}" aria-label="Удалить">×</button>` : ""}
    ${isAdmin && track.editing ? `<form class="track-editor" data-edit-form="${track.id}"><label>Название<input name="title" maxlength="120" required value="${escapeHtml(track.title)}"></label><label>Исполнитель<input name="artist" maxlength="120" value="${escapeHtml(track.artist)}"></label><label>Жанр<input name="genre" maxlength="60" value="${escapeHtml(track.genre)}"></label><div class="editor-actions"><button type="submit">Сохранить</button><button type="button" data-cancel="${track.id}">Отмена</button></div></form>` : ""}
  </div>`).join("");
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
  render();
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
  await refreshAuth();
  await loadTracks();
  adminMessage.textContent = isAdmin ? "Вход выполнен." : "У этой учётной записи нет прав администратора.";
});
logoutButton.addEventListener("click", async () => {
  await supabase.auth.signOut();
  await refreshAuth();
  adminMessage.textContent = "Вы вышли из панели управления.";
});
async function playTrack(track) {
  if (activeId === track.id) { audio.paused ? audio.play() : audio.pause(); return; }
  activeId = track.id; audio.src = track.url;
  playerTitle.textContent = track.title; playerArtist.textContent = track.artist;
  player.hidden = false;
  audio.play().catch(() => { playerTitle.textContent = "Не удалось воспроизвести файл"; });
  render();
}
fileInput.addEventListener("change", async event => {
  if (!isAdmin) { adminMessage.textContent = "Загрузка доступна только администратору."; return; }
  let uploadedCount = 0;
  for (const file of event.target.files) {
    const uploadInfo = getAudioUploadInfo(file);
    if (!uploadInfo.supported) {
      adminMessage.textContent = file.name + ": не удалось определить аудиоформат файла.";
      continue;
    }
    if (file.size > 50 * 1024 * 1024) { adminMessage.textContent = file.name + ": файл больше 50 МБ."; continue; }
    const id = crypto.randomUUID();
    const title = file.name.replace(/\.[^.]+$/, "");
    const path = `${id}/${file.name.replace(/[^\w. -]/g, "_")}`;
    const { error: uploadError } = await supabase.storage.from("music").upload(path, file, { contentType: uploadInfo.contentType, upsert: false });
    if (uploadError) { adminMessage.textContent = "Ошибка загрузки " + file.name + ": " + uploadError.message; continue; }
    const metadata = createTrackMetadata({ title, artist: "Неизвестный исполнитель", duration: 0 });
    const { error: insertError } = await supabase.from("music_tracks").insert({ title: metadata.title, artist: metadata.artist, genre: "", duration: 0, storage_path: path });
    if (insertError) {
      await supabase.storage.from("music").remove([path]);
      adminMessage.textContent = "Файл загружен, но запись не создана: " + insertError.message;
    } else {
      uploadedCount += 1;
    }
  }
  event.target.value = "";
  await loadTracks();
  if (uploadedCount > 0) adminMessage.textContent = "Успешно добавлено треков: " + uploadedCount + ".";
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
audio.addEventListener("loadedmetadata", () => { totalTime.textContent = formatDuration(audio.duration); });
audio.addEventListener("timeupdate", () => { currentTime.textContent = formatDuration(audio.currentTime); progress.value = audio.duration ? audio.currentTime / audio.duration * 100 : 0; });
audio.addEventListener("play", () => { playToggle.textContent = "Ⅱ"; render(); });
audio.addEventListener("pause", () => { playToggle.textContent = "▶"; render(); });
audio.addEventListener("ended", () => { progress.value = 0; });
playToggle.addEventListener("click", () => audio.paused ? audio.play() : audio.pause());
progress.addEventListener("input", () => { if (audio.duration) audio.currentTime = Number(progress.value) / 100 * audio.duration; });
document.querySelector("#close-player").addEventListener("click", () => { audio.pause(); player.hidden = true; });
supabase.auth.onAuthStateChange((_event, session) => { applySession(session); });
await refreshAuth();
await loadTracks();
