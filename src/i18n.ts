export type Lang = "en" | "fr";

export const copy = {
  en: {
    methods: "Methods",
    map: "Map",
    climate: "Climate",
    energy: "Energy",
    lede: "Median page, weighted by popularity rank.",
    tag: "Clean power wasted is still waste.",
    perYear: "per year",
    houses: "houses heated",
    panels: "solar panels",
    search: "Search",
    noMatch: "No match.",
    org: "Company",
    visitors: "Visitors",
    open: "Open page",
    close: "Close",
    inQuebec: "In Québec",
    hidden: "Location hidden",
    unknown: "Location unknown",
    cities: "Cities",
    sites: "Sites",
    size: "Yearly total",
    grade: "Grade",
    legendNote: "White ring: server in Québec. Filled dot: a CDN hides the server.",
    cityNote: "Click a city or a row.",
    zoomed: "Québec",
    thisPage: "This page",
    notMeasured: "Not measured.",
    visits: "visits / month, estimated",
    detailLocked: "Sign in to see the measured pages.",
    detailSend: "Send link",
    detailSent: "Check your email.",
    detailDenied: "This account cannot see page details.",
    detailEmpty: "No pages stored.",
    bytes: "bytes",
    back: "Map",
  },
  fr: {
    methods: "Méthode",
    map: "Carte",
    climate: "Climat",
    energy: "Énergie",
    lede: "Page médiane, pondérée par le rang de popularité.",
    tag: "Gaspiller de l'électricité propre, c'est encore du gaspillage.",
    perYear: "par année",
    houses: "maisons chauffées",
    panels: "panneaux solaires",
    search: "Recherche",
    noMatch: "Aucun résultat.",
    org: "Organisation",
    visitors: "Visiteurs",
    open: "Ouvrir la page",
    close: "Fermer",
    inQuebec: "Au Québec",
    hidden: "Lieu masqué",
    unknown: "Lieu inconnu",
    cities: "Villes",
    sites: "Sites",
    size: "Total annuel",
    grade: "Note",
    legendNote: "Anneau blanc : serveur au Québec. Point plein : un CDN cache le serveur.",
    cityNote: "Cliquez une ville ou une ligne.",
    zoomed: "Québec",
    thisPage: "Cette page",
    notMeasured: "Pas mesuré.",
    visits: "visites / mois, estimées",
    detailLocked: "Connectez-vous pour voir les pages mesurées.",
    detailSend: "Envoyer le lien",
    detailSent: "Regardez vos courriels.",
    detailDenied: "Ce compte ne peut pas voir le détail.",
    detailEmpty: "Aucune page enregistrée.",
    bytes: "octets",
    back: "Carte",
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

export function hostText(lang: Lang, hosting: string): string {
  if (hosting === "quebec") return t(lang, "inQuebec");
  if (hosting === "cdn") return t(lang, "hidden");
  return t(lang, "unknown");
}
