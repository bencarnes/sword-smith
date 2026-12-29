// Build SwordSmith (Wails desktop app).
// Cross-platform (Windows, macOS, Linux). Run from the repository root with
// `bun app/build.ts`, or from here with `bun build.ts`.
// On macOS, `--universal` builds one app for both Apple and Intel processors.
// On Linux, `--install` also adds the app to the applications menu, with its icon.

import { homedir } from "node:os";
import { mkdir } from "node:fs/promises";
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
const platform = process.argv.includes("--universal") ? ["-platform", "darwin/universal"] : [];
await run("wails", ["build", "-s", ...tags, ...platform]);

const binaries: Partial<Record<NodeJS.Platform, string>> = {
  win32: "SwordSmith.exe",
  darwin: "SwordSmith.app",
};
const binary = join(ROOT, "build", "bin", binaries[process.platform] ?? "SwordSmith");
console.log(`\nBuilt: ${binary}`);

if (process.argv.includes("--install")) {
  if (process.platform === "linux") await installLauncher(binary);
  else console.log("--install does nothing here: it is only for Linux.");
}

/** Add a launcher entry for the current user. It runs the app from the build folder. */
async function installLauncher(exe: string): Promise<void> {
  const dataHome = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  const icon = join(dataHome, "icons", "hicolor", "1024x1024", "apps", "SwordSmith.png");
  // The file name must match ProgramName in main.go.
  const entry = join(dataHome, "applications", "SwordSmith.desktop");
  await mkdir(dirname(icon), { recursive: true });
  await mkdir(dirname(entry), { recursive: true });
  await Bun.write(icon, Bun.file(join(ROOT, "build", "appicon.png")));
  // Inside the quotes, these characters need a backslash, which is itself written
  // as two in this file format. A percent sign is doubled.
  const quoted = exe.replace(/[\\"`$]/g, "\\\\$&").replaceAll("%", "%%");
  await Bun.write(
    entry,
    `[Desktop Entry]
Type=Application
Name=SwordSmith
Comment=Edit USFM Bible files
Exec="${quoted}"
Icon=${icon}
StartupWMClass=SwordSmith
Categories=Office;
`,
  );
  console.log(`Added to the applications menu: ${entry}`);
}
