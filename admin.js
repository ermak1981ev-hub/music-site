import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isAdminUser } from "./auth-routing.js?v=20261224-1";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";
import { summarizeAnalytics, getAnalyticsRangeStart } from "./analytics.js?v=20261231-1";
import { getAudioUploadInfo, createAudioUploadBody, createTrackMetadata, getUploadStatusMessage, formatTrackCount } from "./music.js?v=20261224-19";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const dashboard = document.querySelector("#admin-dashboard");
const loading = document.querySelector("#admin-loading");
const uploadInput = document.querySelector("#audio-files");
const uploadMessage = document.querySelector("#upload-message");
const statsMessage = document.querySelector("#stats-message");
const tracksMessage = document.querySelector("#tracks-message");
const trackRows = document.querySelector("#admin-track-rows");
const tracksSection = document.querySelector("#admin-tracks-section");
const trackCount = document.querySelector("#uploaded-track-count");
let isAdmin = false;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

function showDashboard(user) {
  isAdmin = isAdminUser(user);
  if (!isAdmin) {
    location.replace("index.html#admin");
    return false;
  }
  document.querySelector("#admin-email").textContent = user.email ?? "";
  loading.hidden = true;
  dashboard.hidden = false;
  void loadAnalytics();
  void loadTrackCount();
  return true;
}

async function requireAdmin() {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      loading.textContent = "Не удалось проверить вход. Вернись на сайт и попробуй войти ещё раз.";
      return;
    }
    if (!data.session?.user) {
      location.replace("index.html#admin");
      return;
    }
    showDashboard(data.session.user);
  } catch (error) {
    loading.textContent = "Не удалось проверить вход из-за ошибки соединения. Проверь интернет и обнови страницу.";
  }
}

async function loadAnalytics() {
  if (!isAdmin) return;
  const rangeSelect = document.querySelector("#stats-range");
  const range = rangeSelect?.value ?? "7d";
  statsMessage.textContent = "Загружаю статистику…";
  try {
    const events = [];
    const pageSize = 1000;
    const rangeStart = getAnalyticsRangeStart(range);
    for (let offset = 0; ; offset += pageSize) {
      let query = supabase.from("site_events")
        .select("event_type, visitor_id, track_id, track_title, created_at")
        .order("created_at", { ascending: false })
        .range(offset, offset + pageSize - 1);
      if (rangeStart) query = query.gte("created_at", rangeStart);
      const { data, error } = await query;
      if (error) {
        statsMessage.textContent = "Не удалось загрузить статистику: " + error.message;
        return;
      }
      events.push(...(data ?? []));
      if (!data || data.length < pageSize) break;
    }

    const summary = summarizeAnalytics(events, new Date(), range);
    const chartTitle = document.querySelector("#stats-daily-title");
    if (chartTitle) chartTitle.textContent = range === "24h" ? "Активность за 24 часа" : range === "30d" ? "Активность за 30 дней" : "Активность за 7 дней";
    document.querySelector("#stats-visits").textContent = summary.visits.toLocaleString("ru-RU");
    document.querySelector("#stats-unique").textContent = summary.uniqueVisitors.toLocaleString("ru-RU");
    document.querySelector("#stats-plays").textContent = summary.plays.toLocaleString("ru-RU");
    document.querySelector("#stats-downloads").textContent = summary.downloads.toLocaleString("ru-RU");
    const maxValue = Math.max(1, ...summary.daily.flatMap(day => [day.visits, day.plays, day.downloads]));
    document.querySelector("#stats-daily").innerHTML = summary.daily.map(day => {
      const label = new Intl.DateTimeFormat("ru-RU", {day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(day.date + "T00:00:00Z"));
      const bar = (name,value) => '<span class="stats-bar-row"><span>' + name + ': <b>' + value + '</b></span><i><em style="width:' + (value/maxValue*100) + '%"></em></i></span>';
      return '<div class="stats-day"><strong>' + label + '</strong><div>' + bar("Визиты",day.visits) + bar("Слушали",day.plays) + bar("Скачали",day.downloads) + '</div></div>';
    }).join("");
    const topTracks = summary.topTracks.slice(0,10);
    document.querySelector("#stats-track-rows").innerHTML = topTracks.length
      ? topTracks.map(track => '<tr><td>' + escapeHtml(track.title) + '</td><td>' + track.plays + '</td><td>' + track.downloads + '</td></tr>').join("")
      : '<tr><td colspan="3">Пока нет прослушиваний и скачиваний.</td></tr>';
    statsMessage.textContent = "Данные обновлены. Загружено событий: " + events.length.toLocaleString("ru-RU") + ".";
  } catch (error) {
    statsMessage.textContent = "Не удалось загрузить статистику: " + (error?.message ?? String(error));
  }
}

async function loadTrackCount() {
  if (!isAdmin) return;
  trackCount.textContent = "Считаю композиции…";
  try {
    const { count, error } = await supabase.from("music_tracks")
      .select("id", { count: "exact", head: true });
    if (error) {
      trackCount.textContent = "Не удалось получить количество";
      tracksMessage.textContent = "Не удалось посчитать композиции: " + error.message;
      return;
    }
    trackCount.textContent = formatTrackCount(count ?? 0);
  } catch (error) {
    trackCount.textContent = "Не удалось получить количество";
    tracksMessage.textContent = "Не удалось посчитать композиции: " + (error?.message ?? String(error));
  }
}

async function loadTracks() {
  if (!isAdmin) return;
  tracksMessage.textContent = "Загружаю библиотеку…";
  try {
    const { data, count, error } = await supabase.from("music_tracks")
      .select("id,title,artist,storage_path", { count: "exact" }).order("created_at", {ascending:false}).limit(500);
    if (error) {
      tracksMessage.textContent = "Не удалось загрузить библиотеку: " + error.message;
      return;
    }
    trackCount.textContent = formatTrackCount(count ?? data.length);
    trackRows.innerHTML = data.length ? data.map(track => `
      <tr data-track-row="${escapeHtml(track.id)}">
        <td><input data-title value="${escapeHtml(track.title)}" aria-label="Название песни"></td>
        <td><input data-artist value="${escapeHtml(track.artist)}" aria-label="Исполнитель"></td>
        <td><div class="admin-row-actions"><button type="button" data-save>Сохранить</button><button type="button" data-delete>Удалить</button></div></td>
      </tr>`).join("") : '<tr><td colspan="3">В библиотеке пока нет композиций.</td></tr>';
    tracksMessage.textContent = "В библиотеке: " + data.length + " композиций.";
  } catch (error) {
    tracksMessage.textContent = "Не удалось загрузить библиотеку: " + (error?.message ?? String(error));
  }
}

uploadInput.addEventListener("change", async event => {
  const files = Array.from(event.target.files ?? []);
  if (!files.length) return;
  if (!isAdmin) return;
  let uploaded = 0, failed = 0;
  uploadInput.disabled = true;
  for (const file of files) {
    const info = getAudioUploadInfo(file);
    if (!info.supported || file.size > 50 * 1024 * 1024) {
      failed++;
      uploadMessage.textContent = !info.supported
        ? getUploadStatusMessage({state:"unsupported",fileName:file.name})
        : getUploadStatusMessage({state:"too-large",fileName:file.name});
      continue;
    }
    uploadMessage.textContent = getUploadStatusMessage({state:"uploading",fileName:file.name});
    const path = crypto.randomUUID() + "/" + file.name.replace(/[^\w. -]/g,"_");
    try {
      const {error:storageError} = await supabase.storage.from("music").upload(path,createAudioUploadBody(file,info.contentType),{contentType:info.contentType,upsert:false});
      if (storageError) throw storageError;
      const metadata = createTrackMetadata({title:file.name.replace(/\.[^.]+$/,""),artist:"Неизвестный исполнитель",duration:0});
      const {error:insertError} = await supabase.from("music_tracks").insert({title:metadata.title,artist:metadata.artist,genre:"",duration:0,storage_path:path});
      if (insertError) {
        await supabase.storage.from("music").remove([path]);
        throw insertError;
      }
      uploaded++;
    } catch (error) {
      failed++;
      uploadMessage.textContent = "Не удалось загрузить «" + file.name + "»: " + (error?.message ?? String(error));
    }
  }
  uploadInput.value = "";
  uploadInput.disabled = false;
  if (uploaded) {
    uploadMessage.textContent = getUploadStatusMessage({state:"success",count:uploaded});
    await loadTrackCount();
  }
  if (failed) {
    uploadMessage.textContent += " Не удалось загрузить файлов: " + failed + ".";
  }
});

trackRows.addEventListener("click", async event => {
  try {
  const row = event.target.closest("[data-track-row]");
  if (!row || !isAdmin) return;
  if (event.target.closest("[data-save]")) {
    const values = {
      title: row.querySelector("[data-title]").value.trim(),
      artist: row.querySelector("[data-artist]").value.trim()
    };
    if (!values.title || !values.artist) {
      tracksMessage.textContent = "Название и исполнитель не должны быть пустыми.";
      return;
    }
    const {error} = await supabase.from("music_tracks").update(values).eq("id",row.dataset.trackRow);
    tracksMessage.textContent = error ? "Ошибка сохранения: " + error.message : "Изменения сохранены.";
    if (!error) await loadTracks();
  }
  if (event.target.closest("[data-delete]")) {
    const title = row.querySelector("[data-title]").value;
    if (!confirm("Удалить композицию «" + title + "»?")) return;
    const {data,error} = await supabase.from("music_tracks").select("storage_path").eq("id",row.dataset.trackRow).single();
    if (error) {
      tracksMessage.textContent = "Не удалось получить файл: " + error.message;
      return;
    }
    const {error:deleteError} = await supabase.from("music_tracks").delete().eq("id",row.dataset.trackRow);
    if (deleteError) {
      tracksMessage.textContent = "Ошибка удаления: " + deleteError.message;
      return;
    }
    if (data?.storage_path) {
      const {error:storageError} = await supabase.storage.from("music").remove([data.storage_path]);
      if (storageError) tracksMessage.textContent = "Запись удалена, но аудиофайл не удалился: " + storageError.message;
    }
    await loadTracks();
  }
  } catch (error) {
    tracksMessage.textContent = "Ошибка операции: " + (error?.message ?? String(error));
  }
});

document.querySelector("#stats-refresh").addEventListener("click", () => void loadAnalytics());
document.querySelector("#stats-range")?.addEventListener("change", () => void loadAnalytics());
document.querySelector("#open-tracks").addEventListener("click", () => {
  tracksSection.hidden = false;
  void loadTracks();
  tracksSection.scrollIntoView({ behavior: "smooth", block: "start" });
});
document.querySelector("#tracks-close").addEventListener("click", () => {
  tracksSection.hidden = true;
  document.querySelector("#open-tracks").scrollIntoView({ behavior: "smooth", block: "center" });
});
document.querySelector("#tracks-refresh").addEventListener("click", () => void loadTracks());
document.querySelector("#admin-logout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  location.replace("index.html");
});
supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") location.replace("index.html#admin");
  else if (session?.user && !isAdmin) showDashboard(session.user);
});

await requireAdmin();
