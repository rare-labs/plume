type Lang = "en" | "fr";

function locale(lang: Lang) {
  return lang === "fr" ? "fr-CA" : "en-CA";
}

export function num(value: number | null | undefined, lang: Lang): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 0 : abs >= 1 ? 1 : 2;
  return new Intl.NumberFormat(locale(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function money(value: number, lang: Lang): string {
  return new Intl.NumberFormat(locale(lang), {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function compact(value: number, lang: Lang): string {
  return new Intl.NumberFormat(locale(lang), { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function day(iso: string, lang: Lang): string {
  const date = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export function ordinal(rank: number, lang: Lang): string {
  if (lang === "fr") return rank === 1 ? "1er" : `${rank}e`;
  return `#${rank}`;
}

export const ciRedProof: number = "deliberate type error";
