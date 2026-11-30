// Reproduces every check in one go and saves the raw output (with exit codes) to docs/checks/.
// Usage: node scripts/run-checks.mjs   (expects `npx vite preview` already serving dist/).
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs", "checks");
mkdirSync(out, { recursive: true });

const steps = [
  ["typecheck", "npm", ["run", "typecheck"], "typecheck.log"],
  ["build", "npm", ["run", "build"], "build.log"],
  ["test", "npx", ["vitest", "run"], "vitest.log"],
  ["e2e", "node", ["scripts/e2e.mjs"], "e2e.log"],
];

let failed = 0;
const summary = [];
for (const [name, cmd, args, logFile] of steps) {
  const res = spawnSync(cmd, args, { cwd: root, encoding: "utf8", shell: true });
  const banner = "==== " + name + " EXIT=" + res.status + " ====\n";
  writeFileSync(join(out, logFile), banner + (res.stdout ?? "") + (res.stderr ?? "") + "\nEXIT=" + res.status + "\n", "utf8");
  summary.push(name + ": EXIT=" + res.status);
  if (res.status !== 0) failed += 1;
}
process.stdout.write(summary.join("\n") + "\n");
process.exit(failed === 0 ? 0 : 2);
