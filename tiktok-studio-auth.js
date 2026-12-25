import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isAdminUser } from "./auth-routing.js?v=20261224-1";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./supabase-config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const content = document.querySelector("#studio-content");
const message = document.querySelector("#studio-access-message");

function deny(text) {
  content.hidden = true;
  message.hidden = false;
  message.textContent = text;
}

async function authorize() {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      deny("Не удалось проверить права доступа. Вернись в админ-кабинет и попробуй ещё раз.");
      return;
    }
    if (!data.session?.user || !isAdminUser(data.session.user)) {
      deny("Эта студия доступна только администратору. Войди в админ-кабинет сайта.");
      return;
    }
    message.hidden = true;
    content.hidden = false;
  } catch {
    deny("Не удалось проверить права доступа. Проверь подключение к интернету.");
  }
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT" || (session?.user && !isAdminUser(session.user))) {
    deny("Доступ закрыт. Для работы со студией требуется вход администратора.");
    if (event === "SIGNED_OUT") location.replace("./#admin");
  }
});

await authorize();
