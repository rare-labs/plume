import { sigfigs } from "../../measure/avoidable.mjs";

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

export function sig(value: number | null | undefined, lang: Lang): string {
  const rounded = sigfigs(value, 2);
  if (rounded == null || !Number.isFinite(rounded)) return "—";
  const abs = Math.abs(rounded);
  const digits = abs === 0 ? 0 : Math.max(0, 1 - Math.floor(Math.log10(abs)));
  return new Intl.NumberFormat(locale(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(rounded);
}

export function percent(value: number | null | undefined, lang: Lang): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const shown = Math.abs(value * 100);
  const tenths = Math.round(shown * 10) / 10;
  const digits = Number.isInteger(tenths) ? 0 : 1;
  return new Intl.NumberFormat(locale(lang), {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function ordinal(rank: number, lang: Lang): string {
  if (lang === "fr") return rank === 1 ? "1er" : `${rank}e`;
  return `#${rank}`;
}
