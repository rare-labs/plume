// Opens or updates the single nightly data pull request. Never pushes to main.
//
//   node measure/data-pr.mjs            commit results.json, push data/nightly-YYYY-MM-DD, open or update the PR
//   node measure/data-pr.mjs --dry-run  print the body and the label, change nothing
//
// PLUME_DATA_PR_TOKEN   set when the workflow secret DATA_PR_TOKEN exists
// PLUME_NIGHTLY_DATE    UTC date of the run, YYYY-MM-DD. Defaults to today.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { basketFromCrawl, diffResults, labelFor, renderDataPr, prActions } from "./diff.mjs";

const RESULTS = "data/public/results.json";

function git(args, { allowFail = false } = {}) {
  const result = spawnSync("git", args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFail) {
    const detail = (result.stderr || result.stdout || "").trim();
    throw new Error(`git ${args.join(" ")} failed${detail ? `: ${detail}` : ""}`);
  }
  return result;
}

function gh(args) {
  const result = spawnSync("gh", args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "").trim();
    throw new Error(`gh ${args.join(" ")} failed${detail ? `: ${detail}` : ""}`);
  }
  return result;
}

function runNpm(script) {
  const result = spawnSync("npm", ["run", script], { encoding: "utf8", stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`npm run ${script} failed`);
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function publishedBefore() {
  const shown = git(["show", `HEAD:${RESULTS}`]);
  return JSON.parse(shown.stdout);
}

function afterBaskets() {
  try {
    return basketFromCrawl(readJson("data/raw/crawl-plv1.json"));
  } catch {
    return null;
  }
}

function resultsChanged() {
  const worktree = git(["diff", "--quiet", "--", RESULTS], { allowFail: true });
  const index = git(["diff", "--cached", "--quiet", "--", RESULTS], { allowFail: true });
  return worktree.status !== 0 || index.status !== 0;
}

function ensureLabel(name, color, description) {
  const existing = gh(["label", "list", "--limit", "100", "--json", "name"]);
  const names = JSON.parse(existing.stdout || "[]").map((label) => label.name);
  if (names.includes(name)) return;
  gh(["label", "create", name, "--color", color, "--description", description]);
}

function setLabel(number, label) {
  const other = label === "data-flagged" ? "data-clean" : "data-flagged";
  const view = gh(["pr", "view", String(number), "--json", "labels"]);
  const names = JSON.parse(view.stdout || "{}").labels?.map((item) => item.name) ?? [];
  if (names.includes(other)) gh(["pr", "edit", String(number), "--remove-label", other]);
  if (!names.includes(label)) gh(["pr", "edit", String(number), "--add-label", label]);
}

export function buildDataPr({ before, after, afterBaskets: baskets, date, hasToken }) {
  const diff = diffResults(before, after, baskets ? { afterBaskets: baskets } : {});
  return {
    diff,
    label: labelFor(diff),
    body: renderDataPr(diff, { date, hasToken }),
  };
}

export function openDataPr({ dryRun = false, date = new Date().toISOString().slice(0, 10), env = process.env } = {}) {
  const after = readJson(RESULTS);
  const before = publishedBefore();
  const hasToken = String(env.PLUME_DATA_PR_TOKEN ?? "").trim().length > 0;
  const branch = `data/nightly-${after.measuredLabel || date}`;
  if (branch === "main" || !branch.startsWith("data/nightly-")) {
    throw new Error(`refusing to publish nightly results on ${branch}`);
  }
  const built = buildDataPr({
    before,
    after,
    afterBaskets: afterBaskets(),
    date: after.measuredLabel || date,
    hasToken,
  });
  if (dryRun) {
    process.stdout.write(built.body);
    console.log(`label: ${built.label}`);
    console.log(`branch: ${branch}`);
    return built;
  }
  if (!resultsChanged()) {
    console.log("results.json is unchanged. No data pull request.");
    return built;
  }
  if (!hasToken) {
    console.log("DATA_PR_TOKEN is absent. Running schema and unit tests before opening the pull request.");
    runNpm("schema");
    runNpm("test");
  }
  git(["config", "user.name", "github-actions[bot]"]);
  git(["config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com"]);
  git(["checkout", "-B", branch]);
  git(["add", "--", RESULTS]);
  git(["commit", "-m", `Nightly results ${after.measuredLabel || date}`]);
  const remote = `refs/heads/${branch}`;
  const tracking = `refs/remotes/origin/${branch}`;
  const fetched = git(["fetch", "origin", `${remote}:${tracking}`], { allowFail: true });
  if (fetched.status === 0) {
    git(["push", `--force-with-lease=${remote}:${tracking}`, "origin", `HEAD:${branch}`]);
  } else {
    git(["push", "-u", "origin", `HEAD:${branch}`]);
  }
  const listed = gh([
    "pr",
    "list",
    "--base",
    "main",
    "--state",
    "open",
    "--limit",
    "50",
    "--json",
    "number,headRefName,url",
  ]);
  const open = JSON.parse(listed.stdout || "[]");
  const actions = prActions(open, branch);
  const bodyFile = join(mkdtempSync(join(tmpdir(), "plume-data-pr-")), "body.md");
  writeFileSync(bodyFile, built.body);
  ensureLabel("data-flagged", "B60205", "Nightly results moved more than 25% or changed a grade");
  ensureLabel("data-clean", "0E8A16", "Nightly results stayed within the flag rules");
  const title = `Nightly results ${after.measuredLabel || date}`;
  let number;
  let url;
  if (actions.update) {
    number = actions.update.number;
    url = actions.update.url;
    gh(["pr", "edit", String(number), "--title", title, "--body-file", bodyFile]);
  } else {
    const created = gh(["pr", "create", "--base", "main", "--head", branch, "--title", title, "--body-file", bodyFile]);
    url = created.stdout.trim().split("\n").pop();
    const viewed = gh(["pr", "view", branch, "--json", "number,url"]);
    const parsed = JSON.parse(viewed.stdout);
    number = parsed.number;
    url = parsed.url || url;
  }
  setLabel(number, built.label);
  for (const pr of actions.close) {
    gh(["pr", "close", String(pr.number), "--comment", `Superseded by ${url}.`]);
  }
  console.log(url);
  return { ...built, url, number };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isCli) {
  try {
    const date = process.env.PLUME_NIGHTLY_DATE || new Date().toISOString().slice(0, 10);
    openDataPr({ dryRun: process.argv.includes("--dry-run"), date });
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
