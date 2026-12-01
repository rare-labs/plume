import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("node", ["measure/crawl.mjs", ...process.argv.slice(2)]);
const site = process.argv.filter((arg) => arg.startsWith("--site="));
run("node", ["measure/lighthouse.mjs", ...site]);
run("node", ["measure/compute.mjs"]);
