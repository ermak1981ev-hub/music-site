import { filterTracks, formatDuration, createTrackMetadata } from "./music.js";
import { saveAudio, getAudio, deleteAudio } from "./storage.js";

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
const STORAGE_KEY = "music-library-metadata";
let tracks = [];
let activeId = null;
let nextId = 1;

function saveMetadata() {
  const metadata = tracks.map(({ id, title, artist, genre, duration }) => ({ id, title, artist, genre, duration }));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(metadata));
}

function render() {
  const visible = filterTracks(tracks, search.value);
  document.querySelector("#track-count").textContent = `${tracks.length} ${tracks.length === 1 ? "трек" : tracks.length < 5 ? "трека" : "треков"}`;
  if (!visible.length) {
    list.innerHTML = tracks.length
      ? '<div class="empty-state"><h3>Ничего не найдено</h3><p>Попробуй изменить поисковый запрос.</p></div>'
      : '<div class="empty-state"><span class="empty-icon">♫</span><h3>Здесь пока тихо</h3><p>Добавь первый аудиофайл, и он появится в твоей коллекции.</p><a href="#upload">Добавить первый трек ↗</a></div>';
    return;
  }
  list.innerHTML = visible.map((track) => `<div class="track-row">
    <button class="track-play" data-play="${track.id}" aria-label="Воспроизвести ${escapeHtml(track.title)}">${activeId === track.id && !audio.paused ? "Ⅱ" : "▶"}</button>
    <div class="track-meta"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.artist)}${track.genre ? " · " + escapeHtml(track.genre) : ""}</span></div>
    <span class="track-duration">${formatDuration(track.duration)}</span>
    <button class="edit-track" data-edit="${track.id}" aria-label="Редактировать ${escapeHtml(track.title)}">✎</button>
    <button class="remove-track" data-remove="${track.id}" aria-label="Удалить ${escapeHtml(track.title)}">×</button>
  </div>${track.editing ? `<form class="track-editor" data-edit-form="${track.id}">
    <label>Название<input name="title" maxlength="120" required value="${escapeHtml(track.title)}"></label>
    <label>Исполнитель<input name="artist" maxlength="120" value="${escapeHtml(track.artist)}"></label>
    <label>Жанр<input name="genre" maxlength="60" value="${escapeHtml(track.genre)}" placeholder="Например, рок"></label>
    <div class="editor-actions"><button type="submit">Сохранить</button><button type="button" data-cancel-edit="${track.id}">Отмена</button></div>
  </form>` : ""}`).join("");
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

function playTrack(track) {
  if (activeId === track.id) {
    audio.paused ? audio.play() : audio.pause();
    return;
  }
  activeId = track.id;
  audio.src = track.url;
  playerTitle.textContent = track.title;
  playerArtist.textContent = track.artist;
  player.hidden = false;
  audio.play().catch(() => { playerTitle.textContent = "Не удалось воспроизвести файл"; });
  render();
}

async function restoreLibrary() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    for (const item of saved) {
      const metadata = createTrackMetadata(item);
      const blob = await getAudio(metadata.id);
      if (!blob) continue;
      tracks.push({ ...metadata, url: URL.createObjectURL(blob) });
    }
    nextId = Math.max(0, ...tracks.map(track => Number(track.id) || 0)) + 1;
  } catch (error) {
    console.error("Не удалось восстановить музыкальную библиотеку:", error);
  }
  render();
}

fileInput.addEventListener("change", async (event) => {
  for (const file of event.target.files) {
    if (!file.type.startsWith("audio/")) continue;
    const id = nextId++;
    const metadata = createTrackMetadata({ id, title: file.name.replace(/\.[^.]+$/, ""), artist: "Локальный файл" });
    try {
      await saveAudio(id, file);
      const url = URL.createObjectURL(file);
      tracks.push({ ...metadata, url });
    } catch (error) {
      console.error("Не удалось сохранить аудиофайл:", error);
      alert("Не удалось сохранить файл в хранилище браузера. Проверь свободное место.");
    }
  }
  saveMetadata();
  event.target.value = "";
  render();
});

list.addEventListener("click", async (event) => {
  const playButton = event.target.closest("[data-play]");
  const editButton = event.target.closest("[data-edit]");
  const cancelButton = event.target.closest("[data-cancel-edit]");
  const removeButton = event.target.closest("[data-remove]");
  if (playButton) {
    const track = tracks.find((item) => item.id === Number(playButton.dataset.play));
    if (track) playTrack(track);
  }
  if (editButton) {
    const id = Number(editButton.dataset.edit);
    tracks.forEach(track => { track.editing = track.id === id ? !track.editing : false; });
    render();
  }
  if (cancelButton) {
    const track = tracks.find(item => item.id === Number(cancelButton.dataset.cancelEdit));
    if (track) track.editing = false;
    render();
  }
  if (removeButton) {
    const id = Number(removeButton.dataset.remove);
    const removed = tracks.find((item) => item.id === id);
    if (removed?.url) URL.revokeObjectURL(removed.url);
    await deleteAudio(id);
    tracks = tracks.filter((item) => item.id !== id);
    if (activeId === id) { audio.pause(); audio.removeAttribute("src"); activeId = null; player.hidden = true; }
    saveMetadata();
    render();
  }
});

list.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-edit-form]");
  if (!form) return;
  event.preventDefault();
  const track = tracks.find(item => item.id === Number(form.dataset.editForm));
  if (!track) return;
  const data = new FormData(form);
  try {
    Object.assign(track, createTrackMetadata({ ...track, title: data.get("title"), artist: data.get("artist"), genre: data.get("genre") }));
    track.editing = false;
    saveMetadata();
    if (activeId === track.id) {
      playerTitle.textContent = track.title;
      playerArtist.textContent = track.artist;
    }
    render();
  } catch (error) {
    alert(error.message);
  }
});

search.addEventListener("input", render);
audio.addEventListener("loadedmetadata", () => { totalTime.textContent = formatDuration(audio.duration); });
audio.addEventListener("timeupdate", () => {
  currentTime.textContent = formatDuration(audio.currentTime);
  progress.value = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
});
audio.addEventListener("play", () => { playToggle.textContent = "Ⅱ"; render(); });
audio.addEventListener("pause", () => { playToggle.textContent = "▶"; render(); });
audio.addEventListener("ended", () => { progress.value = 0; });
playToggle.addEventListener("click", () => audio.paused ? audio.play() : audio.pause());
progress.addEventListener("input", () => { if (audio.duration) audio.currentTime = (Number(progress.value) / 100) * audio.duration; });
document.querySelector("#close-player").addEventListener("click", () => { audio.pause(); player.hidden = true; });

restoreLibrary();
