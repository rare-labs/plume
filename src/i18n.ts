export type Lang = "en" | "fr";

export const copy = {
  en: {
    signIn: "Sign in",
    signOut: "Sign out",
    why: "Method",
    back: "Ranking",
    region: "Québec",
    orgs: "organizations",
    measured: "Measured",
    carbon: "Carbon",
    energy: "Electricity",
    cost: "Cost",
    perYear: "per year",
    climate: "Carbon",
    search: "Search an organization",
    noMatch: "No organization matches.",
    colOrg: "Organization",
    colGrade: "Grade",
    houses: "houses heated all winter",
    notMeasured: "Not measured",
    rankOf: "of",
    orgCost: "Paid by the organization",
    visitorCost: "Paid by visitors",
    grade: "Grade",
    pageWeight: "Median page",
    visits: "Visits per month",
    server: "Server",
    notDisclosed: "Not disclosed",
    estimated: "estimated",
    thisPage: "This page",
    gradeScale: "Grade per visit",
    layers: "Layers",
    layerWeb: "Public website",
    layerCloud: "Cloud",
    layerSoftware: "Software",
    layerAi: "AI",
    live: "Measured",
    soon: "When connected",
    method: "Calculation",
    why1: "Plume measures the electricity, the money, and the carbon of computing.",
    why2: "This map covers the public website, the only layer visible without the organization. Cloud, software, and AI are added when the organization connects.",
    why3: "The total is one year: the weight of a page, multiplied by visits. In Québec the grid is clean and capacity is tight. The waste is still a cost.",
    tagMeasured: "measured",
    tagModelled: "modelled",
    tagAssumed: "assumed",
    tagMeasuredHelp: "Read on the page or taken from a published source.",
    tagModelledHelp: "Computed from those measurements.",
    tagAssumedHelp: "A default we chose, not a measurement.",
    legendLabel: "How to read the labels",
    avoidable: "Avoidable share",
    impact: "Estimated impact",
    notReliable: "Not yet reliable",
    notReliableHint: "The two measurements disagree.",
    estimate: "estimate",
    avoidableShort: "avoidable",
    shareOf: "of the median page",
    methodsLead: "Plume publishes the electricity, money and carbon of these organizations' websites.",
    methodsScope:
      "The Québec grid factor and the world average both count the whole life of the plants. They come from two published sources. Neither is the inventory figure for what a plant emits only while it runs.",
    methodsPrivate: "How those figures are produced is not published.",
    methodsContact: "Write to the project",
  },
  fr: {
    signIn: "Connexion",
    signOut: "Déconnexion",
    why: "Méthode",
    back: "Classement",
    region: "Québec",
    orgs: "organisations",
    measured: "Mesuré le",
    carbon: "Carbone",
    energy: "Électricité",
    cost: "Coût",
    perYear: "par année",
    climate: "Carbone",
    search: "Chercher une organisation",
    noMatch: "Aucune organisation ne correspond.",
    colOrg: "Organisation",
    colGrade: "Note",
    houses: "maisons chauffées tout l'hiver",
    notMeasured: "Non mesuré",
    rankOf: "sur",
    orgCost: "Payé par l'organisation",
    visitorCost: "Payé par les visiteurs",
    grade: "Note",
    pageWeight: "Page médiane",
    visits: "Visites par mois",
    server: "Serveur",
    notDisclosed: "Non divulgué",
    estimated: "estimé",
    thisPage: "Cette page",
    gradeScale: "Note par visite",
    layers: "Couches",
    layerWeb: "Site public",
    layerCloud: "Nuage",
    layerSoftware: "Logiciels",
    layerAi: "IA",
    live: "Mesuré",
    soon: "À la connexion",
    method: "Calcul",
    why1: "Plume mesure l'électricité, l'argent et le carbone du numérique.",
    why2: "Cette carte couvre le site public, la seule couche visible sans l'organisation. Le nuage, les logiciels et l'IA s'ajoutent quand l'organisation se connecte.",
    why3: "Le total est une année : le poids d'une page, multiplié par les visites. Au Québec, le réseau est propre et la capacité est serrée. Le gaspillage reste un coût.",
    tagMeasured: "mesuré",
    tagModelled: "modélisé",
    tagAssumed: "supposé",
    tagMeasuredHelp: "Lu sur la page ou pris dans une source publiée.",
    tagModelledHelp: "Calculé à partir de ces mesures.",
    tagAssumedHelp: "Une valeur posée par défaut, pas une mesure.",
    legendLabel: "Comment lire les étiquettes",
    avoidable: "Part évitable",
    impact: "Impact estimé",
    notReliable: "Pas encore fiable",
    notReliableHint: "Les deux mesures s'écartent.",
    estimate: "estimation",
    avoidableShort: "évitable",
    shareOf: "de la page médiane",
    methodsLead: "Plume publie l'électricité, l'argent et le carbone des sites de ces organisations.",
    methodsScope:
      "Le facteur du réseau québécois et la moyenne mondiale comptent tous les deux toute la vie des centrales. Ils viennent de deux sources publiées. Ni l'un ni l'autre n'est le chiffre d'inventaire de ce qu'une centrale émet seulement pendant qu'elle tourne.",
    methodsPrivate: "La façon de produire ces chiffres n'est pas publiée.",
    methodsContact: "Écrire au projet",
  },
} as const;

export type Key = keyof typeof copy.en;

export function getLang(): Lang {
  const stored = localStorage.getItem("plume-lang");
  if (stored === "fr" || stored === "en") return stored;
  const language = navigator.language?.toLowerCase() ?? "";
  return language.startsWith("en") ? "en" : "fr";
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
