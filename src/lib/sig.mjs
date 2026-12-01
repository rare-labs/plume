import { sigfigs } from "../../measure/avoidable.mjs";

function locale(lang) {
  return lang === "fr" ? "fr-CA" : "en-CA";
}

function fractionDigits(rounded) {
  const abs = Math.abs(rounded);
  if (abs === 0) return 0;
  return Math.max(0, 1 - Math.floor(Math.log10(abs)));
}

/** Two significant figures, in the page's locale. Full precision stays in the data. */
export function formatSig(value, lang) {
  const rounded = sigfigs(value, 2);
  if (rounded == null || !Number.isFinite(rounded)) return "—";
  const digits = fractionDigits(rounded);
  return new Intl.NumberFormat(locale(lang), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(rounded);
}

/** Canadian dollars at the same two significant figures as {@link formatSig}. */
export function formatMoney(value, lang) {
  const rounded = sigfigs(value, 2);
  if (rounded == null || !Number.isFinite(rounded)) return "—";
  const digits = fractionDigits(rounded);
  return new Intl.NumberFormat(locale(lang), {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(rounded);
}
