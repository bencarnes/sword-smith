// Type-check and test everything: the UI packages, the BibleEdit frontend and
// backend, and the Go parser module.
// Cross-platform (Windows, macOS, Linux). Run from the repository root with
// `bun run build` (not `bun build`, which is Bun's own bundler).

import { join } from "node:path";

const ROOT = import.meta.dir;
const PARSER = "usfm-parser-go";
const APP = "apps/bible-edit";

interface Step {
  readonly cwd: string;
  readonly cmd: readonly string[];
}

const bun = (...args: string[]): string[] => [process.execPath, ...args];

/** Run a step to completion, then print its output in one block. */
async function run({ cwd, cmd }: Step): Promise<boolean> {
  const label = `[${cwd}] ${cmd.join(" ").replace(process.execPath, "bun")}`;
  const start = performance.now();
  let output: string;
  let code: number;
  try {
    const child = Bun.spawn([...cmd], { cwd: join(ROOT, cwd), stdout: "pipe", stderr: "pipe" });
    const [out, err] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    code = await child.exited;
    output = out + err;
  } catch (e) {
    code = 1;
    output = `Could not run '${cmd[0]}': ${e instanceof Error ? e.message : e}\n`;
  }
  const seconds = ((performance.now() - start) / 1000).toFixed(1);
  console.log(`\n==> ${label} — ${code === 0 ? "ok" : `FAILED (exit code ${code})`}, ${seconds}s`);
  if (output.trim()) console.log(output.trimEnd());
  return code === 0;
}

/** Run steps one after another, stopping at the first failure. */
async function sequence(...steps: Step[]): Promise<boolean> {
  for (const step of steps) {
    if (!(await run(step))) return false;
  }
  return true;
}

if (!(await run({ cwd: ".", cmd: bun("install", "--frozen-lockfile") }))) process.exit(1);

const results = await Promise.all([
  run({ cwd: ".", cmd: bun("run", "check") }),
  run({ cwd: ".", cmd: bun("run", "test") }),
  sequence(
    { cwd: PARSER, cmd: ["go", "vet", "./..."] },
    { cwd: PARSER, cmd: ["go", "test", "./..."] },
  ),
  // The Go app embeds frontend/dist, so it only compiles once the bundle exists.
  sequence(
    { cwd: `${APP}/frontend`, cmd: bun("run", "build") },
    { cwd: APP, cmd: ["go", "vet", "./..."] },
    { cwd: APP, cmd: ["go", "test", "./..."] },
  ),
]);

if (results.includes(false)) {
  console.error("\nBuild failed; see the FAILED steps above.");
  process.exit(1);
}
console.log("\nDone.");
