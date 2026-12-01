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
  return unwrap(results) as PreviewData;
}
