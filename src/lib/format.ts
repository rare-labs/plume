export function formatMeasure(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (abs >= 100) {
    return new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 }).format(value);
  }
  if (abs >= 10) {
    return new Intl.NumberFormat("en-CA", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(value);
  }
  if (abs >= 1) {
    return new Intl.NumberFormat("en-CA", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }
  return new Intl.NumberFormat("en-CA", { maximumSignificantDigits: 3 }).format(value);
}

export function formatCad(value: number): string {
  return `CA$${new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 }).format(Math.round(value))}`;
}

export function hostingLabel(hosting: "cdn" | "quebec"): string {
  return hosting === "quebec" ? "Confirmed Québec" : "Hidden behind a CDN";
}
