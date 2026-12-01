import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import Ajv from "ajv";
import {
  bracketCanBeat,
  bracketCentral,
  bracketVisits,
  buildDocument,
  discover,
  extractClaims,
  findCorporations,
  normalizeName,
  previousMonth,
  renderSummary,
  resolveOrganization,
  scopeOf,
} from "../measure/discovery.mjs";

const schema = JSON.parse(readFileSync(new URL("../data/schema/discovery.schema.json", import.meta.url), "utf8"));
const validate = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true }).compile(schema);

const csv = [
  "Corporation number,Business number (BN),Corporate name - form 1,Corporate name - form 2,Governing legislation,Status",
  "100001,,Hydro-Québec,,Canada Business Corporations Act,Active",
  "100002,,La Presse,,Canada Business Corporations Act,Active",
  "100003,,LA PRESSE,,Canada Business Corporations Act,Active",
  "100004,,Dissolved Example,,Canada Business Corporations Act,Dissolved",
].join("\n");

test("the CrUX release date points at the previous dataset month", () => {
  assert.equal(previousMonth("2026-11-10"), "202610");
  assert.equal(previousMonth("2026-01-13"), "202512");
  assert.equal(bracketCentral(1000), 500);
  assert.equal(bracketCentral(5000), 3000);
  assert.equal(bracketVisits(1000), 10_000_000);
  assert.equal(bracketCanBeat(5000, bracketVisits(1000) * 20_000_000), false);
  assert.equal(bracketCanBeat(5000, bracketVisits(1000) * 500_000), true);
});

test("scope keeps .ca, .quebec, a Québec place label, and the allowlist", () => {
  const allow = new Set(["https://www.desjardins.com"]);
  assert.equal(scopeOf("https://www.lapresse.ca", allow), "tld");
  assert.equal(scopeOf("https://www.electionsquebec.qc.ca", allow), "tld");
  assert.equal(scopeOf("https://example.quebec", allow), "tld");
  assert.equal(scopeOf("https://www.montrealgazette.com", allow), null);
  assert.equal(scopeOf("https://www.desjardins.com", allow), "allowlist");
  assert.equal(scopeOf("https://www.google.com", allow), null);
  assert.equal(scopeOf("https://montreal.example.com", allow), "place");
  assert.equal(scopeOf("http://www.lapresse.ca", allow), null);
});

test("a legal name matches one federal corporation, and two matches stay unknown", () => {
  const names = [normalizeName("Hydro-Québec"), normalizeName("La Presse")];
  const indexes = findCorporations(csv, new Set(names), new Set(["100001"]));
  assert.deepEqual(resolveOrganization({ legalNames: ["Hydro-Québec"], corporationNumbers: [] }, indexes), {
    name: "Hydro-Québec",
    corporationNumber: "100001",
  });
  assert.equal(resolveOrganization({ legalNames: ["La Presse"], corporationNumbers: [] }, indexes), null);
  assert.equal(resolveOrganization({ legalNames: ["Not A Corporation"], corporationNumbers: [] }, indexes), null);
  assert.equal(resolveOrganization({ legalNames: [], corporationNumbers: ["100004"] }, indexes), null);
  const html = `<script type="application/ld+json">{"@type":"NewsMediaOrganization","name":"Brand","legalName":"Hydro-Québec","identifier":{"propertyID":"corporation number","value":"100001-0"}}</script>`;
  assert.deepEqual(extractClaims(html), { legalNames: ["Hydro-Québec"], corporationNumbers: ["1000010"] });
  assert.deepEqual(
    extractClaims(`<script type="application/ld+json">{"@type":"Organization","name":"Brand only"}</script>`),
    {
      legalNames: [],
      corporationNumbers: [],
    },
  );
});

test("candidates are the highest impact origins not already measured, and a failed check is replaced by probing on", async () => {
  const rows = [
    { origin: "https://www.heavy.ca", rank: 1000 },
    { origin: "https://www.light.ca", rank: 1000 },
    { origin: "https://www.blocked.ca", rank: 1000 },
    { origin: "https://www.known.ca", rank: 1000 },
    { origin: "https://www.google.com", rank: 1000 },
    { origin: "https://www.later.ca", rank: 5000 },
  ];
  const probed = [];
  const doc = await discover({
    month: "202610",
    cruxFile: "https://example.test/ca/202610.csv.gz",
    now: new Date("2026-12-01T12:00:00.000Z"),
    limit: 2,
    maxBytes: 20_000_000,
    concurrency: 2,
    sites: [{ origin: "https://www.known.ca" }],
    allowlist: [],
    readRows: async () => ({ cruxOrigins: rows.length, rows }),
    robots: async (origin) => origin !== "https://www.blocked.ca",
    probe: async (origin) => {
      probed.push(origin);
      if (origin.endsWith("heavy.ca")) {
        return { ok: true, bytes: 2_000_000, claims: { legalNames: ["Hydro-Québec"], corporationNumbers: [] } };
      }
      return { ok: true, bytes: 100_000, claims: { legalNames: [], corporationNumbers: [] } };
    },
    register: async (wantedNames) => findCorporations(csv, wantedNames, new Set()),
  });
  assert.deepEqual(probed.sort(), ["https://www.heavy.ca", "https://www.later.ca", "https://www.light.ca"]);
  assert.equal(doc.candidates.length, 2);
  assert.equal(doc.candidates[0].origin.value, "https://www.heavy.ca");
  assert.equal(doc.candidates[0].organization.value, "Hydro-Québec");
  assert.equal(doc.candidates[0].organization.status, "measured");
  assert.equal(doc.candidates[0].impact.status, "modelled");
  assert.equal(doc.candidates[0].impact.value, 10_000_000 * 2_000_000);
  assert.equal(doc.candidates[1].origin.value, "https://www.light.ca");
  assert.equal(doc.candidates[1].organization.value, "unknown");
  assert.equal(doc.candidates[1].organization.status, "assumed");
  assert.equal(doc.counts.alreadyMeasured.value, 1);
  assert.equal(doc.counts.skippedRobots.value, 1);
  assert.equal(doc.counts.resolved.value, 1);
  assert.equal(validate(doc), true, JSON.stringify(validate.errors));
  assert.match(renderSummary(doc), /www\.heavy\.ca/);
  assert.doesNotMatch(renderSummary(doc), /google\.com/);
});

test("a bracket that cannot beat the cut is not probed", async () => {
  const probed = [];
  await discover({
    month: "202610",
    cruxFile: "fixture",
    now: new Date("2026-12-01T00:00:00.000Z"),
    limit: 1,
    maxBytes: 1_000,
    sites: [],
    allowlist: [],
    readRows: async () => ({
      cruxOrigins: 2,
      rows: [
        { origin: "https://www.one.ca", rank: 1000 },
        { origin: "https://www.two.ca", rank: 5000 },
      ],
    }),
    robots: async () => true,
    probe: async (origin) => {
      probed.push(origin);
      return { ok: true, bytes: 50_000, claims: { legalNames: [], corporationNumbers: [] } };
    },
    register: async () => ({ byName: new Map(), byId: new Map() }),
  });
  assert.deepEqual(probed, ["https://www.one.ca"]);
});

test("the built document matches the discovery schema", () => {
  const doc = buildDocument({
    month: "202610",
    cruxFile: "https://example.test/202610.csv.gz",
    generatedOn: "2026-12-01",
    counts: {
      cruxOrigins: 1,
      eligible: 1,
      alreadyMeasured: 0,
      probed: 1,
      scored: 1,
      skippedRobots: 0,
      skippedUnusable: 0,
      resolved: 0,
    },
    candidates: [
      {
        origin: "https://www.one.ca",
        rank: 1000,
        visits: 10_000_000,
        bytes: 1000,
        impact: 10_000_000_000,
        yearlyKwh: 1,
        yearlyTonnes: 0.001,
        organization: null,
        corporationNumber: null,
        scope: "tld",
      },
    ],
  });
  assert.equal(validate(doc), true, JSON.stringify(validate.errors));
  assert.equal(doc.candidates[0].organization.value, "unknown");
});
