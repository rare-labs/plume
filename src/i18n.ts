export type Lang = "en" | "fr";

export const copy = {
  en: {
    why: "Why",
    back: "Back",
    climate: "Climate",
    energy: "Energy",
    search: "Search",
    noMatch: "Nothing.",
    houses: "houses",
    winter: "heated all winter",
    org: "The organization",
    visitors: "Visitors",
    year: "this year",
    close: "Close",
    cities: "Cities",
    size: "This year",
    grade: "Grade",
    server: "Server",
    notDisclosed: "Not disclosed",
    notMeasured: "Not measured.",
    thisPage: "This page",
    why1: "A heavy page wastes electricity.",
    why2: "More visitors, more electricity.",
    why3: "Clean energy too. Québec’s is clean.",
  },
  fr: {
    why: "Pourquoi",
    back: "Retour",
    climate: "Climat",
    energy: "Énergie",
    search: "Chercher",
    noMatch: "Rien.",
    houses: "maisons",
    winter: "chauffées tout l'hiver",
    org: "L'organisation",
    visitors: "Les visiteurs",
    year: "cette année",
    close: "Fermer",
    cities: "Villes",
    size: "Cette année",
    grade: "Note",
    server: "Serveur",
    notDisclosed: "Non divulgué",
    notMeasured: "Pas mesuré.",
    thisPage: "Cette page",
    why1: "Une page lourde gaspille de l'électricité.",
    why2: "Plus un site est visité, plus ça consomme.",
    why3: "L'énergie propre aussi. Au Québec, elle est propre.",
  },
} as const;

export type Key = keyof typeof copy.en;

export function getLang(): Lang {
  const stored = localStorage.getItem("plume-lang");
  if (stored === "fr" || stored === "en") return stored;
  return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
}

export function setLang(lang: Lang) {
  localStorage.setItem("plume-lang", lang);
  document.documentElement.lang = lang;
  document.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.lang === lang));
  });
}

export function t(lang: Lang, key: Key): string {
  return copy[lang][key];
}
