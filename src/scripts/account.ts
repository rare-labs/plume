import { createClient, type User } from "@supabase/supabase-js";
import { getLang, t } from "../i18n";

const supabase = createClient(
  "https://hhsihmvcvcdursghvjva.supabase.co",
  "sb_publishable_KHvPaOSQBKzG-GD_AjhPUg_ofCP62-8",
);

export function bootAccount() {
  const found = document.querySelector<HTMLElement>("#account");
  if (!found) return;
  const root: HTMLElement = found;
  let user: User | null = null;
  let open = false;

  function render() {
    const lang = getLang();
    if (!user) {
      root.innerHTML = `<button type="button" class="signin" data-signin>${t(lang, "signIn")}</button>`;
      root.querySelector<HTMLButtonElement>("[data-signin]")?.addEventListener("click", () => {
        void supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: location.href },
        });
      });
      return;
    }
    const person = profile(user);
    const face = person.avatar
      ? `<img src="${escapeAttr(person.avatar)}" alt="" />`
      : `<span class="initial">${escapeText(person.first.slice(0, 1))}</span>`;
    root.innerHTML = `
      <button type="button" class="avatar" aria-expanded="${open}" aria-label="${escapeAttr(person.name)}">
        ${face}
      </button>
      <div class="account-menu" ${open ? "" : "hidden"}>
        <div class="who-card">
          ${face}
          <div>
            <strong>${escapeText(person.name)}</strong>
            <span>${escapeText(person.email)}</span>
          </div>
        </div>
        <hr />
        <button type="button" class="item" data-signout>${t(lang, "signOut")}</button>
      </div>`;
    root.querySelector<HTMLButtonElement>(".avatar")?.addEventListener("click", (event) => {
      event.stopPropagation();
      open = !open;
      render();
    });
    root.querySelector<HTMLButtonElement>("[data-signout]")?.addEventListener("click", () => {
      open = false;
      void supabase.auth.signOut();
    });
  }

  document.addEventListener("click", (event) => {
    if (!open || root.contains(event.target as Node)) return;
    open = false;
    render();
  });
  document.addEventListener("plume-lang", render);
  supabase.auth.onAuthStateChange((_event, session) => {
    user = session?.user ?? null;
    open = false;
    render();
  });
  void supabase.auth.getSession().then(({ data }) => {
    user = data.session?.user ?? null;
    render();
  });
}

function profile(user: User) {
  const meta = user.user_metadata ?? {};
  const name = text(meta.full_name) || text(meta.name) || user.email || "";
  const avatar = text(meta.avatar_url) || text(meta.picture);
  const first = name.split(/\s+/)[0] || name;
  return { name, first, avatar, email: user.email ?? "" };
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;");
}
