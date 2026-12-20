import { tracks as initialTracks, filterTracks, formatDuration } from "./music.js";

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
let tracks = [...initialTracks];
let activeId = null;
let nextId = 1;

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
    <div class="track-meta"><strong>${escapeHtml(track.title)}</strong><span>${escapeHtml(track.artist)}</span></div>
    <span class="track-duration">${formatDuration(track.duration)}</span>
    <button class="remove-track" data-remove="${track.id}" aria-label="Удалить ${escapeHtml(track.title)}">×</button>
  </div>`).join("");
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

fileInput.addEventListener("change", (event) => {
  for (const file of event.target.files) {
    if (!file.type.startsWith("audio/")) continue;
    const url = URL.createObjectURL(file);
    tracks.push({ id: nextId++, title: file.name.replace(/\.[^.]+$/, ""), artist: "Локальный файл", genre: "", duration: 0, url });
  }
  event.target.value = "";
  render();
});

list.addEventListener("click", (event) => {
  const playButton = event.target.closest("[data-play]");
  const removeButton = event.target.closest("[data-remove]");
  if (playButton) {
    const track = tracks.find((item) => item.id === Number(playButton.dataset.play));
    if (track) playTrack(track);
  }
  if (removeButton) {
    const id = Number(removeButton.dataset.remove);
    const removed = tracks.find((item) => item.id === id);
    if (removed?.url) URL.revokeObjectURL(removed.url);
    tracks = tracks.filter((item) => item.id !== id);
    if (activeId === id) { audio.pause(); audio.removeAttribute("src"); activeId = null; player.hidden = true; }
    render();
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
render();
