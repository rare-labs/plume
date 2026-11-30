import { createClient } from "@supabase/supabase-js";
import { copy, getLang, hostText, setLang, t, type Key } from "../i18n";

const url = "https://hhsihmvcvcdursghvjva.supabase.co";
const key = "sb_publishable_KHvPaOSQBKzG-GD_AjhPUg_ofCP62-8";
const supabase = createClient(url, key);

function applyStaticCopy() {
  const lang = getLang();
  setLang(lang);
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((node) => {
    const key = node.dataset.i18n;
    if (key && key in copy.en) node.textContent = t(lang, key as Key);
  });
  document.querySelectorAll<HTMLElement>("[data-host]").forEach((node) => {
    node.textContent = hostText(lang, node.dataset.host ?? "");
  });
}

document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((button) => {
  button.addEventListener("click", () => {
    localStorage.setItem("plume-lang", button.dataset.lang === "fr" ? "fr" : "en");
    applyStaticCopy();
  });
});
applyStaticCopy();

const root = document.querySelector<HTMLElement>("#detail");
const slug = root?.dataset.slug;
if (!root || !slug) {
  // language toggle only
} else {
  const form = root.querySelector<HTMLFormElement>("form");
  const status = root.querySelector<HTMLElement>(".status");
  const list = root.querySelector<HTMLElement>(".pages");

  async function showPages() {
    const lang = getLang();
    const { data, error } = await supabase.rpc("admin_pages", { site: slug });
    if (error) {
      if (status) status.textContent = t(lang, "detailDenied");
      return;
    }
    if (!list) return;
    const rows = (data ?? []) as { url: string; role: string; bytes: number | null; ok: boolean }[];
    if (!rows.length) {
      list.textContent = t(lang, "detailEmpty");
      return;
    }
    list.innerHTML = `<ul>${rows
      .map((row) => {
        const kb = row.bytes == null ? "—" : `${Math.round(row.bytes / 1000)} KB`;
        return `<li>${kb} · ${row.role} · ${row.url.replace("https://", "")}</li>`;
      })
      .join("")}</ul>`;
    if (form) form.hidden = true;
    if (status) status.textContent = "";
  }

  supabase.auth.getSession().then(({ data }) => {
    if (data.session) showPages();
  });

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const lang = getLang();
    const email = new FormData(form).get("email");
    if (typeof email !== "string" || !email.includes("@")) return;
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: location.href },
    });
    if (status) status.textContent = error ? error.message : t(lang, "detailSent");
  });
}
