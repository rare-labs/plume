export type Lang = "en" | "fr";

export const copy = {
  en: {
    signIn: "Sign in",
    signOut: "Sign out",
    why: "Product",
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
    why1: "Plume measures the electricity, the money, and the carbon of computing.",
    why2: "This map covers the public website, the only layer visible without the organization. Cloud, software, and AI are added when the organization connects.",
    why3: "The total is one year: the weight of a page, multiplied by visits. In Québec the grid is clean and capacity is tight. The waste is still a cost.",
  },
  fr: {
    signIn: "Connexion",
    signOut: "Déconnexion",
    why: "Produit",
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
    why1: "Plume mesure l'électricité, l'argent et le carbone du numérique.",
    why2: "Cette carte couvre le site public, la seule couche visible sans l'organisation. Le nuage, les logiciels et l'IA s'ajoutent quand l'organisation se connecte.",
    why3: "Le total est une année : le poids d'une page, multiplié par les visites. Au Québec, le réseau est propre et la capacité est serrée. Le gaspillage reste un coût.",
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
  document.dispatchEvent(new Event("plume-lang"));
}

export function t(lang: Lang, key: Key): string {
  return copy[lang][key];
}
