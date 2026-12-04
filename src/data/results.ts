import type { PreviewData } from "./preview";

export type Status = "measured" | "modelled" | "assumed";
export type Labelled<T> = { value: T; status: Status; source: string };

function isLabelled(input: unknown): input is Labelled<unknown> {
  return (
    typeof input === "object" &&
    input !== null &&
    !Array.isArray(input) &&
    "value" in input &&
    "status" in input &&
    "source" in input
  );
}

/** Replaces every `{ value, status, source }` with its value, so the UI keeps reading plain numbers. */
export function unwrap(input: unknown): unknown {
  if (isLabelled(input)) return input.value;
  if (Array.isArray(input)) return input.map(unwrap);
  if (typeof input === "object" && input !== null) {
    return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, unwrap(value)]));
  }
  return input;
}

export function publicData(results: unknown): PreviewData {
  const data = unwrap(results) as PreviewData & {
    method?: unknown;
    sites: Array<{ reason?: unknown }>;
  };
  delete data.method;
  for (const site of data.sites ?? []) delete site.reason;
  return data;
}

export type StatusBook = {
  totals: Record<string, Status>;
  sites: Record<string, Record<string, Status>>;
};

/** Status of each labelled number, keyed so the page can show it without dropping the plain values. */
export function statusBook(input: unknown): StatusBook {
  const results = input as {
    totals: Record<string, Labelled<unknown>>;
    sites: Array<{ slug: string; avoidable: Record<string, Labelled<unknown>> } & Record<string, Labelled<unknown>>>;
  };
  const totals: Record<string, Status> = {};
  for (const [key, value] of Object.entries(results.totals ?? {})) {
    if (isLabelled(value)) totals[key] = value.status;
  }
  const sites: Record<string, Record<string, Status>> = {};
  for (const site of results.sites ?? []) {
    const fields: Record<string, Status> = {};
    for (const key of [
      "tonnes",
      "mwh",
      "orgCad",
      "visitorCad",
      "bytesMedian",
      "visitsPerMonth",
      "grade",
      "hosting",
      "wh",
    ]) {
      const value = site[key];
      if (isLabelled(value)) fields[key] = value.status;
    }
    for (const key of ["bytes", "lhBytes", "share", "yearlyKwh", "yearlyTonnes"]) {
      const value = site.avoidable?.[key];
      if (isLabelled(value)) fields[`avoidable.${key}`] = value.status;
    }
    sites[site.slug] = fields;
  }
  return { totals, sites };
}
