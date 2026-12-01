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
    methodsHow: "How we measure",
    methodsHowBody:
      "We open each page the way a new visitor would: a private window, no click on the cookie banner, once on a desktop screen and once on a phone. We wait until the page has loaded and the network has gone quiet, scroll down so images further down the page load, and add up every byte that arrived. We repeat this several times and keep the middle value. A site's number is the middle of its pages: the homepage and a few pages linked from the menu or the sitemap. The ranking uses the desktop measurement.",
    methodsCounts: "What counts",
    methodsCountsBody:
      "Every byte that travelled over the network to show the page: images, scripts, fonts, and video that started downloading. Bytes already inside the page itself are not counted. No form is submitted and no cookie is accepted.",
    methodsBot: "PlumeBot and robots.txt",
    methodsBotBody:
      "The crawler says who it is. Its name, PlumeBot, is added to an ordinary Chrome, with a link to the technical note. Before measuring, it reads the site's robots.txt and follows it. A page that disallows PlumeBot is skipped. We do not disguise the crawler when a site refuses it.",
    methodsSources: "Sources",
    methodsSourcesBody:
      "Popularity is the Chrome UX Report (CrUX) for Canada, October 2026, in the list published by the HTTP Archive (Internet Health Report). Visits are a scenario taken from that rank, not a measured audience. Electricity and carbon come from CO2.js 0.19.0, by the Green Web Foundation, using the Sustainable Web Design model, version 4. Québec's grid is counted at 41 grams of CO₂ per kilowatt-hour: the 2025 Electricity Maps figure for zone CA-QC, shipped in CO2.js. The dollar amounts use Hydro-Québec's public rates.",
    methodsLabels: "Three labels",
    methodsLabelsBody:
      "Measured: read on the page or taken from a published source. Modelled: computed from those measurements. Assumed: a default we chose, such as a pin on the map, or hosting we could not identify.",
    methodsLimits: "Known limits",
    methodsLimitsBody:
      "Cookie banners are left alone, so a site that loads more only after consent looks lighter than it is for someone who accepts. Video counts only for what downloads during the measurement, not for a long visit. Some sites answer a declared bot with a challenge page. Bombardier's Imperva challenge does this, so Bombardier is not measured. Some pages are unstable. Hopper's flight deals sometimes show a long list and sometimes an empty page, at the same address, so a page that does that is left out of the site's number. The avoidable share compares what Lighthouse says could have been smaller, such as unused code and heavy images, with the bytes we measured. The same file can be flagged more than once. When Lighthouse and our measurement disagree by more than a fifth, we do not publish the share.",
    methodsUnreliable: "Right now that is",
    methodsTechnical: "Technical detail",
    methodsDoc: "Technical note (METHODS.md)",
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
    methodsHow: "Comment on mesure",
    methodsHowBody:
      "On ouvre chaque page comme un nouveau visiteur : une fenêtre privée, sans cliquer sur la bannière de cookies, une fois sur un écran d'ordinateur et une fois sur un téléphone. On attend que la page ait fini de charger et que le réseau se calme, on défile vers le bas pour que les images plus loin se chargent, puis on additionne chaque octet arrivé. On recommence plusieurs fois et on garde la valeur du milieu. Le chiffre d'un site est le milieu de ses pages : l'accueil et quelques pages liées dans le menu ou le plan du site. Le classement utilise la mesure ordinateur.",
    methodsCounts: "Ce qui compte",
    methodsCountsBody:
      "Chaque octet qui a voyagé sur le réseau pour afficher la page : images, scripts, polices, vidéo qui a commencé à se télécharger. Les octets déjà inclus dans la page elle-même ne comptent pas. Aucun formulaire n'est envoyé, aucun cookie n'est accepté.",
    methodsBot: "PlumeBot et robots.txt",
    methodsBotBody:
      "Le robot dit qui il est. Son nom, PlumeBot, est ajouté à un Chrome ordinaire, avec un lien vers la note technique. Avant de mesurer, il lit le robots.txt du site et le respecte. Une page qui interdit PlumeBot est laissée de côté. Si un site le refuse, on ne se déguise pas.",
    methodsSources: "Sources",
    methodsSourcesBody:
      "La popularité vient du Chrome UX Report (CrUX) pour le Canada, en octobre 2026, dans la liste publiée par le HTTP Archive (Internet Health Report). Les visites sont un scénario tiré de ce rang, pas une audience mesurée. L'électricité et le carbone viennent de CO2.js 0.19.0, de la Green Web Foundation, modèle Sustainable Web Design version 4. Le réseau du Québec est compté à 41 grammes de CO₂ par kilowattheure : le facteur 2025 d'Electricity Maps pour la zone CA-QC, livré dans CO2.js. Les montants en dollars utilisent les tarifs publics d'Hydro-Québec.",
    methodsLabels: "Trois étiquettes",
    methodsLabelsBody:
      "Mesuré : lu sur la page ou pris dans une source publiée. Modélisé : calculé à partir de ces mesures. Supposé : une valeur posée par défaut, par exemple un point sur la carte, ou un hébergement qu'on n'a pas pu identifier.",
    methodsLimits: "Limites connues",
    methodsLimitsBody:
      "Les bannières de cookies restent intactes. Un site qui ne charge ses traceurs qu'après le consentement paraît plus léger qu'il ne l'est pour qui accepte. La vidéo ne compte que pour ce qui se télécharge pendant la mesure, pas pour une longue visite. Certains sites répondent à un robot déclaré par une page de défi. Le défi Imperva de Bombardier fait cela : Bombardier n'est pas mesuré. Certaines pages sont instables. Les aubaines de Hopper affichent tantôt une longue liste, tantôt une page vide, pour la même adresse. Une page qui fait cela est retirée du chiffre du site. La part évitable compare ce que Lighthouse juge pouvoir être plus petit, comme le code inutilisé et les images lourdes, aux octets que nous avons mesurés. Un même fichier peut être signalé plus d'une fois. Quand Lighthouse et notre mesure s'écartent de plus d'un cinquième, on ne publie pas la part.",
    methodsUnreliable: "En ce moment, cela concerne",
    methodsTechnical: "Détail technique",
    methodsDoc: "Note technique (METHODS.md)",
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
