import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { diffResults, labelFor, prActions, renderDataPr, DIFF_MARKER } from "../measure/diff.mjs";
import { historyGate } from "../measure/record-run.mjs";

function site(slug, { name = slug, wh = 1, grade = "C", basket } = {}) {
  return {
    slug,
    name,
    wh: { value: wh, status: "modelled", source: "test" },
    grade: { value: grade, status: "modelled", source: "test" },
    ...(basket ? { basket } : {}),
  };
}

function results(measuredLabel, sites) {
  return { measuredLabel, sites };
}

test("a Wh/visit move of more than 25% is flagged and 25% is not", () => {
  const over = diffResults(
    results("2026-11-02", [site("a", { wh: 1 })]),
    results("2026-12-02", [site("a", { wh: 1.26 })]),
  );
  assert.deepEqual(over.flagged, [{ slug: "a", reasons: ["wh"] }]);
  const exact = diffResults(
    results("2026-11-02", [site("a", { wh: 1 })]),
    results("2026-12-02", [site("a", { wh: 1.25 })]),
  );
  assert.deepEqual(exact.flagged, []);
  const under = diffResults(
    results("2026-11-02", [site("a", { wh: 1 })]),
    results("2026-12-02", [site("a", { wh: 1.2 })]),
  );
  assert.deepEqual(under.flagged, []);
});

test("a grade change is flagged", () => {
  const changed = diffResults(
    results("2026-11-02", [site("mcgill", { grade: "C" })]),
    results("2026-12-02", [site("mcgill", { grade: "A" })]),
  );
  assert.deepEqual(changed.flagged, [{ slug: "mcgill", reasons: ["grade"] }]);
  const same = diffResults(
    results("2026-11-02", [site("mcgill", { grade: "C" })]),
    results("2026-12-02", [site("mcgill", { grade: "C" })]),
  );
  assert.deepEqual(same.flagged, []);
});

test("an unchanged organization is not flagged, and a basket change is still listed", () => {
  const before = results("2026-11-02", [
    site("radio-canada", {
      basket: {
        seed: "radio-canada:2026-11",
        urls: ["https://ici.radio-canada.ca/a", "https://ici.radio-canada.ca/b"],
      },
    }),
  ]);
  const after = results("2026-12-02", [
    site("radio-canada", {
      basket: {
        seed: "radio-canada:2026-12",
        urls: ["https://ici.radio-canada.ca/b", "https://ici.radio-canada.ca/c"],
      },
    }),
  ]);
  const diff = diffResults(before, after);
  assert.equal(diff.orgs[0].flagged, false);
  assert.deepEqual(diff.orgs[0].pages.added, ["https://ici.radio-canada.ca/c"]);
  assert.deepEqual(diff.orgs[0].pages.removed, ["https://ici.radio-canada.ca/a"]);
  assert.equal(diff.orgs[0].seedBefore, "radio-canada:2026-11");
  assert.equal(diff.orgs[0].seedAfter, "radio-canada:2026-12");
  assert.equal(labelFor(diff), "data-clean");
});

test("a new organization and a removed organization are flagged", () => {
  const diff = diffResults(
    results("2026-11-02", [site("gone", { name: "Gone" })]),
    results("2026-12-02", [site("fresh", { name: "Fresh" })]),
  );
  assert.deepEqual(diff.flagged.map((org) => org.slug).sort(), ["fresh", "gone"]);
  assert.deepEqual(diff.orgs.find((org) => org.slug === "fresh").reasons, ["new"]);
  assert.deepEqual(diff.orgs.find((org) => org.slug === "gone").reasons, ["removed"]);
  assert.equal(labelFor(diff), "data-flagged");
});

test("pages that were never saved are not listed as added", () => {
  const diff = diffResults(
    results("2026-12-02", [site("radio-canada")]),
    results("2026-12-02", [
      site("radio-canada", { basket: { seed: "radio-canada:2026-12", urls: ["https://ici.radio-canada.ca/a"] } }),
    ]),
  );
  assert.equal(diff.orgs[0].pages.recorded, false);
  assert.deepEqual(diff.orgs[0].pages.added, []);
  assert.equal(diff.orgs[0].seedBefore, "radio-canada:2026-12");
  assert.equal(diff.orgs[0].seedBeforeDerived, true);
});

test("the pull request body starts with a marker the label can be read from", () => {
  const diff = diffResults(
    results("2026-11-02", [site("mcgill", { name: "McGill", wh: 1, grade: "C" })]),
    results("2026-12-02", [site("mcgill", { name: "McGill", wh: 2, grade: "A" })]),
  );
  const body = renderDataPr(diff, { date: "2026-12-02", hasToken: false });
  const marker = body.split("\n")[0];
  assert.match(marker, new RegExp(`^<!-- ${DIFF_MARKER} `));
  const parsed = JSON.parse(marker.slice(marker.indexOf("{"), marker.lastIndexOf("}") + 1));
  assert.equal(parsed.date, "2026-12-02");
  assert.equal(parsed.label, "data-flagged");
  assert.deepEqual(parsed.flagged, [{ slug: "mcgill", reasons: ["wh", "grade"] }]);
  assert.match(body, /McGill/);
  assert.match(body, /by hand/);
  const withToken = renderDataPr(diff, { date: "2026-12-02", hasToken: true });
  assert.match(withToken, /DATA_PR_TOKEN/);
  assert.doesNotMatch(withToken, /started by hand/);
});

test("only other nightly data pull requests are closed", () => {
  const actions = prActions(
    [
      { number: 3, headRefName: "data/nightly-2026-12-02" },
      { number: 2, headRefName: "data/nightly-2026-12-01" },
      { number: 14, headRefName: "cto/d1-d5-headline" },
    ],
    "data/nightly-2026-12-02",
  );
  assert.equal(actions.update.number, 3);
  assert.deepEqual(
    actions.close.map((pr) => pr.number),
    [2],
  );
});

test("a scheduled run without Supabase secrets is not allowed to continue", () => {
  const gate = historyGate({ env: {}, eventName: "schedule", noHistory: false });
  assert.equal(gate.ok, false);
  assert.match(gate.message, /SUPABASE_URL/);
  assert.match(gate.message, /SUPABASE_SERVICE_ROLE_KEY/);
  const local = historyGate({ env: {}, eventName: "", noHistory: true });
  assert.equal(local.ok, true);
  assert.equal(local.skip, true);
});

test("the nightly command exits non-zero in scheduled mode when the secrets are missing", () => {
  const env = { ...process.env, GITHUB_EVENT_NAME: "schedule", SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "" };
  const result = spawnSync(process.execPath, ["measure/nightly.mjs", "--dry-run"], { encoding: "utf8", env });
  assert.notEqual(result.status, 0);
  assert.match(`${result.stderr}`, /SUPABASE_URL/);
  assert.match(`${result.stderr}`, /SUPABASE_SERVICE_ROLE_KEY/);
});

test("a local dry run can skip history, and a hand-started workflow cannot", () => {
  const local = spawnSync(process.execPath, ["measure/nightly.mjs", "--dry-run", "--no-history"], {
    encoding: "utf8",
    env: { ...process.env, GITHUB_EVENT_NAME: "", SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "" },
  });
  assert.equal(local.status, 0);
  assert.match(`${local.stdout}${local.stderr}`, /not set/);
  const dispatched = spawnSync(process.execPath, ["measure/nightly.mjs", "--dry-run", "--no-history"], {
    encoding: "utf8",
    env: { ...process.env, GITHUB_EVENT_NAME: "workflow_dispatch", SUPABASE_URL: "", SUPABASE_SERVICE_ROLE_KEY: "" },
  });
  assert.notEqual(dispatched.status, 0);
  assert.match(`${dispatched.stderr}`, /--no-history/);
});

test("a dry run of the data pull request prints the marker and does not switch branches", () => {
  const branch = spawnSync("git", ["branch", "--show-current"], { encoding: "utf8" }).stdout;
  const result = spawnSync(process.execPath, ["measure/data-pr.mjs", "--dry-run"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(DIFF_MARKER));
  assert.match(result.stdout, /data-clean|data-flagged/);
  assert.equal(spawnSync("git", ["branch", "--show-current"], { encoding: "utf8" }).stdout, branch);
});

test("the nightly workflow does not push to main and does not ignore a failed pull request", () => {
  const yml = readFileSync(new URL("../.github/workflows/nightly-crawl.yml", import.meta.url), "utf8");
  assert.doesNotMatch(yml, /continue-on-error/);
  assert.doesNotMatch(yml, /git push/);
  assert.match(yml, /data-pr\.mjs/);
  assert.match(yml, /DATA_PR_TOKEN/);
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const methods = readFileSync(new URL("../METHODS.md", import.meta.url), "utf8");
  assert.match(readme, /DATA_PR_TOKEN/);
  assert.match(methods, /DATA_PR_TOKEN/);
});
