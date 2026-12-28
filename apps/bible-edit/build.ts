// Build BibleEdit (Wails desktop app).
// Cross-platform (Windows, macOS, Linux). Run from the repository root with
// `bun run build:bible-edit`, or from here with `bun build.ts`.

import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";

const ROOT = import.meta.dir;

// Make this Bun and `go install`-ed tools (wails) reachable even if their
// directories aren't on PATH.
const toolDirs = [dirname(process.execPath), process.env.GOBIN, join(homedir(), "go", "bin")];
process.env.PATH = [...toolDirs, process.env.PATH].filter(Boolean).join(delimiter);

async function run(cmd: string, args: string[], cwd = ROOT): Promise<void> {
  console.log(`> ${cmd} ${args.join(" ")}`);
  const exe = Bun.which(cmd, { PATH: process.env.PATH });
  if (!exe) {
    console.error(`\nError: '${cmd}' is not installed or not on PATH.`);
    process.exit(1);
  }
  const code = await Bun.spawn([exe, ...args], {
    cwd,
    env: process.env,
    stdio: ["inherit", "inherit", "inherit"],
  }).exited;
  if (code !== 0) {
    console.error(`\nError: '${cmd} ${args.join(" ")}' failed (exit code ${code}).`);
    process.exit(code);
  }
}

function hasPkgConfig(pkg: string): boolean {
  try {
    return Bun.spawnSync(["pkg-config", "--exists", pkg]).success;
  } catch {
    return false;
  }
}

const frontend = join(ROOT, "frontend");

console.log("==> frontend dependencies");
await run("bun", ["install", "--frozen-lockfile"], frontend);

console.log("\n==> frontend production bundle");
await run("bun", ["run", "build"], frontend);

// Ubuntu 24.04+ only ships WebKitGTK 4.1, which Wails needs a build tag for.
const tags: string[] = [];
if (
  process.platform === "linux" && !hasPkgConfig("webkit2gtk-4.0") &&
  hasPkgConfig("webkit2gtk-4.1")
) {
  tags.push("-tags", "webkit2_41");
  console.log("==> using Go build tag webkit2_41 (WebKitGTK 4.1)");
}

// -s: the frontend was already built above.
console.log("\n==> wails build");
await run("wails", ["build", "-s", ...tags]);

const binaries: Partial<Record<NodeJS.Platform, string>> = {
  win32: "BibleEdit.exe",
  darwin: "BibleEdit.app",
};
console.log(`\nBuilt: ${join(ROOT, "build", "bin", binaries[process.platform] ?? "BibleEdit")}`);
