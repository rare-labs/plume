/**
 * Layout preview only.
 * Yearly MWh and grades are the figures from the accepted 28 November 2026
 * study frame. They are not a new measurement. Hopper's own figure was not
 * readable in that frame, so it has no number here.
 * Tonnes for the other rows are that MWh converted with the same ratio as
 * Radio-Canada in the frame (49.3 t / 64.5 MWh). Dollars are shown only for
 * Radio-Canada, the one row whose dollars were in the frame.
 */
export type Hosting = "cdn" | "quebec" | "unknown";

export type PreviewSite = {
  slug: string;
  name: string;
  url: string;
  sector: string;
  city: string;
  corridor: "Montréal" | "Québec / Lévis";
  lat: number;
  lng: number;
  hosting: Hosting;
  /** Street or postal placement. City means the dot is the city, not an office. */
  place: string;
  grade: "A+" | "A" | "B" | "C" | "D" | "E" | "F" | null;
  mwh: number | null;
  tonnes: number | null;
  bytesMedian?: number | null;
  visitsPerMonth?: number | null;
  orgCad?: number | null;
  visitorCad?: number | null;
  wh?: number | null;
  mb?: number;
  visits?: string;
};

const ratio = 49.3 / 64.5;

function row(partial: Omit<PreviewSite, "tonnes"> & { tonnes?: number }): PreviewSite {
  const tonnes = partial.tonnes ?? (partial.mwh == null ? null : Math.round(partial.mwh * ratio * 100) / 100);
  return { ...partial, tonnes };
}

export const preview = {
  product: "Plume",
  edition: "Québec",
  measuredLabel: "28 Nov 2026",
  preview: true,
  totals: { mwh: 269, tonnes: 206, houses: 21, panels: 565, sites: 14 },
  cities: [
    { id: "montreal", name: "Montréal", lat: 45.5, lng: -73.62, sites: 10, mwh: 222 },
    { id: "quebec", name: "Québec / Lévis", lat: 46.81, lng: -71.21, sites: 4, mwh: 46.8 },
  ],
  sites: [
    row({
      slug: "radio-canada",
      name: "Radio-Canada (ICI)",
      url: "https://ici.radio-canada.ca",
      sector: "Media",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.5182,
      lng: -73.55092,
      hosting: "cdn",
      place: "Maison de Radio-Canada",
      grade: "F",
      mwh: 64.5,
      tonnes: 49.3,
      wh: 1.07,
      mb: 5.54,
      orgCad: 38456,
      visitorCad: 2964,
      visits: "5M",
    }),
    row({
      slug: "la-presse",
      name: "La Presse",
      url: "https://www.lapresse.ca",
      sector: "Media",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.50663,
      lng: -73.5571,
      hosting: "cdn",
      place: "750, boulevard Saint-Laurent",
      grade: "F",
      mwh: 54,
    }),
    row({
      slug: "le-devoir",
      name: "Le Devoir",
      url: "https://www.ledevoir.com",
      sector: "Media",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.51461,
      lng: -73.55893,
      hosting: "cdn",
      place: "1265, rue Berri",
      grade: "F",
      mwh: 50.9,
    }),
    row({
      slug: "desjardins",
      name: "Mouvement Desjardins",
      url: "https://www.desjardins.com",
      sector: "Finance",
      city: "Lévis",
      corridor: "Québec / Lévis",
      lat: 46.8017,
      lng: -71.1698,
      hosting: "cdn",
      place: "100, rue des Commandeurs",
      grade: "D",
      mwh: 18.4,
    }),
    row({
      slug: "ville-de-montreal",
      name: "Ville de Montréal",
      url: "https://montreal.ca",
      sector: "City",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.50884,
      lng: -73.55414,
      hosting: "cdn",
      place: "Hôtel de ville",
      grade: "F",
      mwh: 17.6,
    }),
    row({
      slug: "gouvernement-du-quebec",
      name: "Gouvernement du Québec",
      url: "https://www.quebec.ca",
      sector: "Government",
      city: "Québec",
      corridor: "Québec / Lévis",
      lat: 46.80868,
      lng: -71.2142,
      hosting: "cdn",
      place: "Hôtel du Parlement",
      grade: "C",
      mwh: 16.4,
    }),
    row({
      slug: "hydro-quebec",
      name: "Hydro-Québec",
      url: "https://www.hydroquebec.com",
      sector: "Utility",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.50791,
      lng: -73.56265,
      hosting: "cdn",
      place: "75, boulevard René-Lévesque Ouest",
      grade: "C",
      mwh: 15.1,
    }),
    row({
      slug: "mcgill",
      name: "Université McGill",
      url: "https://www.mcgill.ca",
      sector: "University",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.50689,
      lng: -73.57871,
      hosting: "cdn",
      place: "845, rue Sherbrooke Ouest",
      grade: "C",
      mwh: 12.7,
    }),
    row({
      slug: "universite-laval",
      name: "Université Laval",
      url: "https://www.ulaval.ca",
      sector: "University",
      city: "Québec",
      corridor: "Québec / Lévis",
      lat: 46.78117,
      lng: -71.27414,
      hosting: "quebec",
      place: "Cité-Universitaire",
      grade: "F",
      mwh: 6.91,
    }),
    row({
      slug: "ville-de-quebec",
      name: "Ville de Québec",
      url: "https://www.ville.quebec.qc.ca",
      sector: "City",
      city: "Québec",
      corridor: "Québec / Lévis",
      lat: 46.81388,
      lng: -71.20797,
      hosting: "quebec",
      place: "Hôtel de ville",
      grade: "D",
      mwh: 5.11,
    }),
    row({
      slug: "bombardier",
      name: "Bombardier",
      url: "https://bombardier.com",
      sector: "Industry",
      city: "Dorval",
      corridor: "Montréal",
      lat: 45.47602,
      lng: -73.72874,
      hosting: "cdn",
      place: "Registered office, Dorval",
      grade: "F",
      mwh: 4.1,
    }),
    row({
      slug: "udem",
      name: "Université de Montréal",
      url: "https://www.umontreal.ca",
      sector: "University",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.50476,
      lng: -73.61454,
      hosting: "quebec",
      place: "2900, boulevard Édouard-Montpetit",
      grade: "F",
      mwh: 2.52,
    }),
    row({
      slug: "dialogue",
      name: "Dialogue",
      url: "https://www.dialogue.co",
      sector: "Health",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.50054,
      lng: -73.57703,
      hosting: "cdn",
      place: "2200, rue Stanley",
      grade: "F",
      mwh: 0.656,
    }),
    row({
      slug: "hopper",
      name: "Hopper",
      url: "https://www.hopper.com",
      sector: "Travel",
      city: "Montréal",
      corridor: "Montréal",
      lat: 45.53,
      lng: -73.59,
      hosting: "cdn",
      place: "Montréal, street address not verified",
      grade: "F",
      mwh: null,
    }),
  ] satisfies PreviewSite[],
};

export type PreviewData = typeof preview;
