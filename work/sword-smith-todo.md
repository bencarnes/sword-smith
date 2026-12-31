# Fork sword-smith repo, improve build speed, simplify solution structure

Status: the new repo exists (step 0). Steps 1 (remove Ladle), 2 (Bun and TypeScript 7), 3 (one `app/` folder), 4 (rename to SwordSmith), 5 (test waits and leftovers) and 6 (docs) are done. So are steps 7 (behavior issues found while writing the requirements) and 8 (opening a file without its folder). Still open: checking Windows and macOS ("Other platforms" in step 2).

**Summary:** start a new `sword-smith` GitHub repo with the full history of `UsfmTools`. There, remove Ladle, then replace Deno and npm with Bun and TypeScript 7, then rearrange the repo around one `app/` folder that contains all the UI code, then rename the app from BibleEdit to SwordSmith, then remove the fixed test waits, then clean up the docs. In a trial, the UI tests dropped from about 30s in today's `deno task build` to about 11s, and to 6.6s without the fixed test waits.

All paths below are relative to the repo root. Steps 1 to 6 happen in the new repo, `/home/ben/sword-smith`; the old one is `/home/ben/UsfmTools`.

## Why replace Deno

In October 2026 the Deno team announced they are joining Cloudflare. They will ship monthly bug and security fixes for about a year, then [stop developing the runtime](https://www.heise.de/en/news/Cloudflare-to-discontinue-Deno-runtime-Open-source-community-to-take-over-11487398.html). It stays open source, so others may continue it. The move is worth making, but it is not an emergency.

## Where the time goes

Measured 2026-12-27 on a 4-core Linux machine with warm caches unless noted. These are the current Deno and npm timings, plus one TypeScript 7 comparison. Single runs, except the two frontend type checks (three runs each), so treat them as approximate.

| Step | Time |
|---|---|
| **`usfm-controls` tests, run serially as `build.ts` does** | **28.8s** |
| Same tests plus `usfm-model`, using the root `deno task test` (`--parallel`) | 14.8s |
| Type checks (cached), `usfm-model` tests, Go vet and Go tests (cached) | under 3s total |
| App: Vite bundle | 12.6s |
| App: frontend type check, TypeScript 5.9.3 (not part of any build today) | 2.4–2.6s |
| Same type check with TypeScript 7.1.2 | 0.34s |
| App: Go vet, then Go tests (not part of `deno task build` today) | 3.7s + 3.8s |
| App: Go compile | 90s the first time, 2s or less after |

The app's Go compile was timed with `go build` directly, not through `wails build`, which also does other work such as generating bindings.

## 0. Create the new repo

Start `bencarnes/sword-smith` on GitHub from the `main` branch of `bencarnes/UsfmTools`, keeping every commit and its original ID. This is a new repo based on a fork of the original UsfmTools.

`git clone` refuses a folder that already has files in it, and this document is already there. Pull the history into the folder instead:

```bash
cd /home/ben/sword-smith
git init -b main
git pull --tags https://github.com/bencarnes/UsfmTools.git main

# Expect 89 commits, with 563f993 the latest, unless UsfmTools has moved on
git log --oneline | wc -l
git log -1 --oneline

git add build_speed_and_simplicity_improvements.md
git commit -m "Add build speed and simplicity plan"

# Creates the GitHub repo, sets it as origin and pushes main
gh repo create sword-smith --public --source=. --remote=origin --push
git push origin --tags
```

These commands were run on 2026-12-27. All 89 commits and both tags came across with their original IDs.

- [x] Choose public or private. _Done: public, like `UsfmTools`._
- [x] Check the other `UsfmTools` branches for anything still wanted. Only `main` and the tags (`v0.9.0`, `v0.9.0_win`) were copied; other branches can still be fetched from the old repo.
- [x] Run the commands above, then check the commits and tags on GitHub. _Done: `main` and both tags on GitHub match the local repo._
- [x] Run `deno task build` in the new folder to confirm it works before changing anything. _Done: all checks and tests passed._
- [x] Copy `.claude/settings.local.json` from the old folder if you want the same Claude Code permissions. Git ignores it. Claude Code's saved memory is also tied to the old folder path.

**What does not come across:** issues, pull requests, the v0.9.0 release page and its downloads. They stay in `UsfmTools`, which is a reason to archive it rather than delete it. Many old commit messages mention pull requests by number, such as `(#76)`. In the new repo, GitHub will link those numbers to the new repo's own pull requests once they exist.

### Make `todo.md` the single planning document

`todo.md` is both the backlog and the history of changes, with more detail than the commit messages give.

Do this once the new repo is on GitHub and before step 1, so later pull requests tick off tasks in one place.

- [x] Add this document to the top of `todo.md`. _Done: `todo.md` already gives each topic its own `#` heading, so no heading levels changed._
- [x] Keep all existing `todo.md` entries, including finished ones, as history.
- [x] Delete `build_speed_and_simplicity_improvements.md`. _Done: this section replaces it._
- [x] Delete the `Plan/` folder. _Done: it held only a 3-line README and had not really been used._
- [x] Update `AGENTS.md` and `README.md`. _Done: removed the mentions of `Plan/` and described `todo.md` as the backlog and change history. `AGENTS.md` also asks for finished items to be ticked off with a short note._

## 1. Remove Ladle

**Why:** a control that worked in Ladle did not necessarily work in the application, so supporting Ladle meant extra work and complexity. I rarely used it for testing, and it wasn't worth the cost.

This is mostly a simplification; Ladle is not what makes the build slow.

- [x] Delete the 9 `*.stories.tsx` files (634 lines) and `.ladle/` in `packages/usfm-controls/`. _Done: deleted all 9 and the folder._
- [x] Delete `vite.config.ts`, `tailwind.config.js` and `postcss.config.js` in `packages/usfm-controls/`. The app has its own Vite and Tailwind config. _Done: deleted. The app's JavaScript bundle is byte-identical before and after._
- [x] In `packages/usfm-controls/deno.json`, remove the `ladle` and `ladle:build` tasks and the `@ladle/react`, `vite`, `@vitejs/plugin-react`, `tailwindcss` and `autoprefixer` imports. _Done: removed._
- [x] Remove the `@lezer/lr` import too, after confirming it is unused (no direct imports were found in `src`). _Done: no imports in `src` or `tests` either. It is still installed as a dependency of the CodeMirror packages._
- [x] Regenerate `deno.lock`, if this lands before the Bun migration. _Done: 538 npm packages down to 42, with no version changes to the ones that stay._
- [x] In `build.ts`, remove the `node_modules` cleanup, which exists only for Ladle. _Done: removed, along with its `removeDir` helper._
- [x] Move `fixture-host.ts` and `sample-bsb-genesis-usfm.ts` into `tests/`, and drop `createFixtureUsfmShellHost` and its options type from the public exports. With the stories gone, only `usfm-shell.test.tsx` uses them. _Done: moved and dropped from the exports._
- [x] Update `AGENTS.md`, `README.md` and `packages/usfm-controls/README.md`. _Done: updated, plus the Ladle mention in `usfm-parser-go/README.md`, the `storybook-static/` line in `.gitignore`, and code comments that mentioned stories or Storybook._
- [x] Remove the workaround in `UsfmPreview.tsx` that accepted `versePerLine` as a string, and its test. _Done: only Storybook passed strings; every caller in the app passes a boolean._

For fast UI feedback, run `wails dev -tags webkit2_41` in `apps/bible-edit/`. It hot-reloads the real app with the real Go engine.

## 2. Replace Deno and npm with Bun

The same UI code is currently set up twice: Deno for checks and tests, npm/Vite for the app. Bun can replace both, so tuning the Deno build first would be throwaway work.

### Trial results

Bun 1.5.0 was run on copies outside the repo, with small stand-ins for Deno's test library and file functions.

| Job | Now | With Bun |
|---|---|---|
| All UI tests | About 30s in `deno task build`, 15–17s with `--parallel` | About 11s; 180 of 180 passed in three consecutive runs |
| Same, without the 200ms waits | Not measured | 6.6s, all passed (one run) |
| App's Vite bundle | 12.6s | 7.1s, same output filenames and sizes (one run each) |
| Type check of the real UI source | `deno check` | TypeScript 7 in 0.7s, no errors (one run) |

### Tasks

**Packages**

- [x] Replace the `deno.json` files, `deno.lock` and `package-lock.json` with `package.json` workspaces and `bun.lock`. Step 3 reduces these to a single `package.json`. _Done: new lockfile seeded from the old ones, so the app ships the same package versions as before. `@lezer/lr` is no longer listed in the frontend, since it is only an indirect dependency._
- [x] Add `@testing-library/dom` as an explicit dependency. _Done: added to `usfm-controls`._
- [x] Use TypeScript 7 for all type checks, with a `tsconfig.json` covering the UI packages. _Done: TypeScript 7.1.2. The root `tsconfig.json` covers both packages with their tests, and the build scripts; the frontend keeps its own stricter one._

**Tests**

- [x] Swap the `@std/testing` and `@std/expect` imports for `bun:test` in all 29 test files and `deno-test-setup.ts`, and rename that file. _Done: renamed to `dom-test-hooks.ts`. `testing-react.ts` now imports `@testing-library/react/pure`; the normal entry sees Bun's global hooks and switches on `act` warnings that Deno never showed._
- [x] Replace `spy` with a small helper or Bun's `mock`. Bun's mock records calls in a different shape, so those assertions would change. _Done: used `mock` and changed the assertions._
- [x] Replace `Deno.readDir` and `Deno.readTextFile` in three `usfm-model` tests with `node:fs/promises`. _Done: replaced._
- [x] Preload `dom-setup.ts` in `bunfig.toml`. Without it, 68 tests fail because Testing Library loads before the DOM exists. _Done: preloaded._
- [x] Run tests with `bun test --parallel`, which also isolates each file. _Done: 179 tests in 10–13s. That is the trial's 180 minus the one removed with Ladle._

**Build**

- [x] Port `build.ts` and `apps/bible-edit/build.ts` to Bun, and replace the `deno task` commands with package scripts. _Done: `bun run build` and `bun run build:bible-edit`. Note that `bun build` is a different command, Bun's own bundler._
- [x] Run the UI tests, type checks and Go checks in parallel. _Done: the full `bun run build` takes about 17s, with Go's compile cache warm, and now includes the app._
- [x] Cover the app as well. The build currently skips the BibleEdit frontend type check and its Go vet and tests. _Done: all three are in the build. The frontend is bundled first, because the Go app embeds it._
- [x] Point the install, build and dev commands in `wails.json` at Bun. Run Vite with `bun --bun` so it does not need Node. _Done: done, and the npm package aliases in `vite.config.ts` are gone because the workspace makes them unnecessary._
- [x] Replace `deno lint`, since Bun has no linter. Biome and Oxlint are candidates; neither has been tried here. _Done: Oxlint, with `bun run lint`. It found only unused imports, now removed. One rule is off (`no-useless-spread`), because it flags deliberate copies._
- [x] Update `AGENTS.md` and the READMEs. _Done: updated._

**Security**

- [x] Disable npm install scripts, which let any dependency run code on the machine. _Done: `ignoreScripts = true` in `bunfig.toml`, and an empty `trustedDependencies` in `package.json`, because Bun otherwise runs scripts for a built-in list of trusted packages. Tested with a package that has a `postinstall` script: it ran without the settings and was blocked with them, including when installing from the frontend folder as Wails does. The only packages here with install scripts are `esbuild` and `fsevents` (macOS only); builds work without them on Linux._

Keep Vite for bundling. Wails' dev mode and the Tailwind setup already work with it, and Bun's own bundler would add risk for little gain.

### Check during the migration

- [x] **An extra error message.** Bun logs a CodeMirror "Calls to EditorView.update are not allowed while an update is in progress" error twice per run, although every test passes. Deno's output does not show it. The trace points to happy-dom's simulated text selection, but the trial also resolved fresh package versions, so find the cause before dismissing it. _Done: harmless, and only in the tests. happy-dom fires `selectionchange` immediately, in the middle of CodeMirror's update; browsers fire it afterwards. It is intermittent: 1 of 4 full runs with the newest package versions, none with the locked ones._
- [x] **The full app.** `wails build` and `wails dev` have not been tried with Bun. _Done: on Linux, `wails build` produces the binary, and `wails dev` starts the app and serves the frontend. The built app was also run by hand and works fine._
- [x] **Other platforms.** The trial ran only on Linux, not Windows or macOS. _Done: every push to `main` now runs `bun build.ts` and builds the app on Windows, macOS and Linux (`.github/workflows/build.yml`), and all three pass with Bun 1.5.0. This does not start the built apps, and `wails dev` has not been tried on Windows or macOS._

### Why TypeScript 7

Bun runs TypeScript without checking it, so a separate type checker is still needed. TypeScript 7 is the compiler rewritten in Go, and is now the regular `typescript` package on npm; the frontend's lockfile has 5.9.3. It checked the frontend in 0.34s instead of 2.4–2.6s, so covering the app costs almost nothing.

## 3. Rearrange the folders

The app folder is called `app/` rather than `sword-smith/`, so its name does not repeat the repo's. Renaming the app itself is step 4.

There is one app and one UI codebase, so the `apps/` and `packages/` folders add nesting without separating anything.

```text
app/                Wails app and Go backend (was apps/bible-edit/)
  frontend/         all UI code, in one package
    src/app/        app startup and Wails wiring (was apps/bible-edit/frontend/src/)
    src/components/ and src/language-service/  (was packages/usfm-controls/src/)
    src/model/      (was packages/usfm-model/src/)
    tests/          tests from both packages
    wailsjs/        generated Wails bindings
usfm-parser-go/     unchanged
bibles/             unchanged
```

The app already has a `frontend/` folder, mostly startup and Wails wiring. `usfm-controls` and `usfm-model` merge into it. This is where Wails looks by default, so its frontend, bindings and embed settings stay as they are.

**Move the code**

- [x] Move `apps/bible-edit/` to `app/`, including its `frontend/` folder. _Done: moved._
- [x] Merge `usfm-controls` and `usfm-model` into `app/frontend/`, with one `package.json`, `tsconfig.json`, Vite config and Tailwind config. _Done: one of each, all in `app/frontend/`, with the same locked package versions. With no root `package.json`, the build commands are now `bun build.ts` and `bun app/build.ts`; the package scripts run from `app/frontend/`. The linter's config stays at the root, because Oxlint cannot reach the build scripts from a subfolder._
- [x] Replace the `@usfm-tools/controls` and `@usfm-tools/model` imports with relative ones, then delete the matching Vite aliases. _Done: done._
- [x] Delete the hand-maintained 168-line type file, `usfm-controls.d.ts`. The UI source passes TypeScript 7 on its own, but has not been checked under the app's stricter settings. _Done: deleted. The UI source and tests pass the stricter settings unchanged._
- [x] Remove package exports that nothing uses any more. _Done: deleted 8 `index.ts` files and trimmed the other 5. The code they exported is unchanged, so some of it may now be unused._
- [x] Delete the empty `apps/` and `packages/` folders. _Done: deleted._

**Update the paths**

- [x] In `app/go.mod`, change the `replace` path to `../usfm-parser-go`. _Done: done._
- [x] The build scripts, the stylesheet import in `main.tsx`, the root `.gitignore` and Tailwind's content paths. _Done: updated._
- [x] `AGENTS.md`, `UITerminology.md` and the READMEs, including the one in `usfm-parser-go/`. _Done: paths and names updated. The two UI READMEs are now `app/frontend/README.md` and `app/frontend/src/model/README.md`; step 6 combines them._

The Bible corpus paths in the tests should not need changing: `app/frontend/tests/` is as deep as `packages/usfm-model/tests/`, and the Go module does not move.

**Check**

- [x] All tests and type checks pass, and both `wails build` and `wails dev` work. The new layout has not been tried. _Done: on Linux: all 179 tests pass, `wails build` produces the binary, and `wails dev` starts the app. The app bundle is the same size as before, with identical CSS._
- [x] The build creates `app/frontend/dist` before running Go checks on the app. It is git-ignored, and Go fails to compile when an embedded folder is missing. This is already true today. _Done: `build.ts` bundles the frontend first._

Use `git mv` and keep behaviour changes out of this PR, so Git tracks the moves and the diff stays easy to review. Merge or close other open branches first, since moving this many files will cause conflicts.

**Trade-off:** a single package no longer enforces the boundary between the reusable controls and the app. If the controls should be published separately one day, keep `src/components/` from importing `src/app/`.

## 4. Rename the app to SwordSmith

Use `SwordSmith` where users see the name and in the file names that use `BibleEdit` today. Use `sword-smith` for packages and commands. The app folder stays `app/`.

**App name**

- [x] Window title in `main.go` and page title in `frontend/index.html`: `SwordSmith`. _Done: renamed._
- [x] `wails.json`: `name` to `sword-smith` and `outputfilename` to `SwordSmith`. _Done: renamed._
- [x] The app's build script: the binary names it reports (`SwordSmith`, `SwordSmith.exe`, `SwordSmith.app`). _Done: renamed._

**Code names**

- [x] `go.mod`: module path to `github.com/usfm-tools/sword-smith`, plus the two imports in `app.go`. _Done: renamed._
- [x] `frontend/package.json`: `name` to `sword-smith-frontend`, then update the lockfile. _Done: renamed. Bun does not update the project name in `bun.lock`, so that line was edited by hand._
- [x] The `build:bible-edit` command, or its replacement after the Bun move: `build:sword-smith`. _Done: no rename needed. Step 3 replaced it with `bun app/build.ts`._
- [x] Mentions in code comments, `AGENTS.md`, `UITerminology.md` and the READMEs, including the one in `usfm-parser-go/`. Leave completed entries in `work/` as history. _Done: updated._

- [x] Mentions of `UsfmTools` as the repo name: `README.md`, `AGENTS.md`, the root build script's output and the author in `wails.json`. _Done: the README title and the author are now `SwordSmith`, and `AGENTS.md` calls the repo `sword-smith`. The Go module path keeps its `usfm-tools` organisation name._

**Saved user data**

The app stores its current folder, recent folders and theme in `BibleEdit/BibleEdit_Session.json` under the user's config folder (`~/.config` on Linux). Renaming the path without a migration would make the app start as if newly installed.

- [x] Change the path to `SwordSmith/SwordSmith_Session.json`: the folder name in `app.go`, and `SessionFileName` in `internal/files/access.go` with its tests. _Done: changed._
- [x] On startup, if the new file is missing and the old one exists, copy the old one to the new path. Leave the old file in place, so an older build still works. _Done: `MigrateLegacy` in `internal/session/migrate.go`. It writes a temporary file and renames it, so an interrupted copy is never mistaken for a session._
- [x] The file-access rules allow only the exact session file name, so let the migration read the old name without allowing it generally. _Done: the migration reads the old file directly. A test checks that the file service still refuses the old name._
- [x] Test three cases: only the old file exists, both exist (the new one wins), and neither exists. _Done: in `app/app_test.go`. The first also checks that later changes leave the old file alone._

**Check**

- [x] `git grep -niE "bible-?edit"` finds only the migration code, its tests, and the planning files in `work/`. _Done: also a line in `app/README.md` that explains the migration._
- [x] The app starts with its previous folder, recent folders and theme. _Done: on Linux, the built app was started with a copy of a real BibleEdit session and copied it across unchanged. The tests check that all three values load._
- [x] Old `BibleEdit` binaries in the git-ignored `build/bin/` are removed, so they are not run by mistake. _Done: removed._

The `usfm-parser-go` module keeps its name.

## 5. Remove the test waits and leftovers

- [x] **Remove the fixed 200ms wait after each test.** The shared test setup (`deno-test-setup.ts` today) applies it to 48 tests across 6 files, about 9.6s of sleeping in total, and 25 of those tests are in `UsfmShell`. All tests passed without it in one Bun run, but clean up the pending timers properly rather than just deleting it, or tests may become flaky. _Done: removed. No timer cleanup was missing: a trace of every timer found 43 tests with timers still running at the end, and unmounting cleared all of them. Without the wait, all 179 tests passed in 9 of 9 full runs, 3 of them under heavy CPU load. On their own the UI tests now take 5–8s, down from 10–13s; inside `bun build.ts`, which runs other steps at the same time, about 12s, down from 14–19s._
- [x] **Remove the `.sh` wrappers** if the package scripts make them redundant. _Done: removed both; they only ran `bun build.ts`._

## 6. Clean up the docs

Steps 1 to 5 each update the docs they affect, so the docs are never wrong in between. This last pass combines what is left and catches contradictions.

- [x] **Combine the package READMEs.** Merge `app/frontend/src/model/README.md` into `app/frontend/README.md`, and shorten it. Drop the parts that describe a public library API, since the code is now internal to the app. _Done:_ One frontend README of about 100 lines replaces the two (about 500 lines together). It keeps the folder layout, the design reasons, the model helpers and the commands. The prop tables and usage examples are gone: they described a public library, several were wrong, and the props are documented in the source.
- [x] **Read every doc from start to finish:** `README.md`, `AGENTS.md`, `UITerminology.md`, `app/README.md`, `app/frontend/README.md` and `usfm-parser-go/README.md`. Fix anything outdated, repeated or contradictory, and check the links between them. _Done:_ Checked the docs against the code. `app/README.md` said not to detect the Linux system theme through Go, although the app does that at startup; it now describes what the app does. The old frontend README described a validation delay and props that no longer matched the code; those parts are gone. Also removed some repetition and linked `UITerminology.md` from the README and `AGENTS.md`. All links between the docs work.
- [x] **Try the commands** in those docs, and fix any that fail. _Done:_ Ran all of them on Linux in a fresh clone, plus the Go examples from the parser README. One `bun build.ts` run failed while the machine was short of memory because of leftover scratch copies, and its log was lost. It passed when repeated, both as is and with an empty Go cache (64s).
- [x] **Search for leftovers:** `git grep -niE "deno|ladle|storybook|npm|usfm-model|usfm-controls|apps/|packages/|bible-?edit|UsfmTools"`. Matches are fine in `work/`, the session file migration and references to the npm registry. "Deno" also matches ordinary words in the Bible text, such as "denounce". _Done:_ What is left is allowed: the session migration, npm registry notes, and `NodeNote` in the Go code, which happens to contain "deno". Go comments that pointed to deleted TypeScript files, and comments about Tauri/Electron and library use, were reworded.
- [x] **Keep finished entries in `work/` as they are.** They are history, so old names and paths in them are correct. _Done:_ Left unchanged.

## 7. Fix the behavior issues found while writing the requirements

Reading the code for `Requirements.md` turned up these. None of them come from the move to this repo.

- [x] **Failed saves show no message.** When a file could not be written (read-only, disk full, drive disconnected), the save button did nothing visible, and "Save" in the unsaved changes dialog seemed dead. _Done:_ A failed save now shows a dialog with the reason, and the unsaved changes dialog shows the reason and stays open. The changes stay in the tab either way. That dialog also saved the file twice; now it saves once, and always the latest text (choosing "Save" within half a second of typing could save slightly old text). Added tests, and requirement 11.5.
- [x] **Saving changes line endings.** The editor works with LF, so a file with Windows line endings (CRLF) is saved with LF, and version control shows every line as changed. Remember which kind a file had when it was opened, and save it the same way. Decide what to do with files that mix both. _Done:_ The shell notes a file's line endings when it reads the file and restores them when it saves. A file that mixes them is saved with its most common one, as other editors do, so the odd lines out do change. Added tests, and requirement 11.6.
- [x] **Files that aren't UTF-8 are damaged by saving.** Found while fixing the line endings. In an older encoding such as Windows-1252, letters like é are replaced with � when the file is opened (Go does this when it sends the text to the UI), and saving writes the � to disk. At least refuse to open such files, with a message; converting them could come later. _Done:_ `Read` in `app/internal/files` refuses USFM files that aren't UTF-8, and the shell shows the reason instead of opening them. This also covers files that can't be read for other reasons, such as deleted ones; clicking those used to do nothing. The folder search lists the files it had to skip. Converting old encodings is not included, because the app can't reliably tell which one a file uses. Added tests, and requirements 5.7 and 13.7.
- [x] **Empty files aren't listed.** `buildUsfmFilePickerGroups` skips files with no text, so a blank USFM file can't be opened from the file list, although search does read it. List them in the last group with the other files that have no book code. Then update requirement 4.5. _Done:_ Removed the check, so blank files are listed in the last group. Files that can't be read are now listed too, and opening one shows the reason. Also removed the made-up `\p` header that files starting with a chapter marker were given to get past the check. Added a test, and updated requirement 4.5.
- [x] **Footnote text isn't shown in the preview.** Only the caller (the footnote's symbol) appears; the text is in the page but hidden by `src/styles.css`. First decide how to show it, for example on pointing at the caller or at the end of the chapter. Then update requirement 9.2. _Done:_ Pointing at the symbol shows the text in a small popup, which keeps the preview uncluttered. The popup sits outside the chapters, because they clip whatever sticks out of them. The symbols are now blue and easier to hit. Added a test, and updated requirement 9.2.
- [x] **Words run together in the preview.** Found while showing the footnotes. The preview trimmed the spaces around every piece of text, so `The \nd Lord\nd* spoke` showed as "TheLordspoke". _Done:_ The preview now drops only the space that belongs to a marker and the spaces at the ends of a line. Compared the output for the whole BSB before and after, in both layouts: only spaces changed. Added tests.

## 8. Open a single USFM file without its folder

Before this step, the only way to open a file was to open its folder first. The user should be able to open and edit one USFM file on its own, whether or not a Bible folder is open.

A file opened this way is a **standalone file**. It won't benefit from future checks against the other books, such as whether a reference points to a real verse. That is accepted.

- [x] **Add an "Open file" button** that shows the system's file dialog, limited to `.usfm` and `.sfm` files. It must work with no folder open. Suggested place: next to "Open new folder" in the folder selector. Also consider Ctrl+O. _Done:_ The button is there, and Ctrl+O (Cmd+O on a Mac) does the same.
- [x] **Open the file in a tab of the active tab group,** like any other file. Editing, preview, errors, saving and the unsaved changes dialog should work the same. The current folder, the file list and the recent folders must not change. _Done:_ It goes through the same code as a click in the file list, so nothing else had to change.
- [x] **Treat a file from the open folder as a normal file.** If the chosen file is in the current folder, it must behave as if it was clicked in the file list, so the same file never has two separate copies being edited. Tabs are already matched by full path, so this should mostly work; check it on Windows, where the same path can be written in different ways. _Done:_ The backend asks the system whether the chosen file is one of the files in the current folder, and if so uses the path from the file list. This handles upper and lower case on Windows, and links. Tested with a link on Linux; not yet tried on Windows.
- [x] **Show which files are standalone.** Two tabs can now have the same file name but come from different folders, for example two copies of `GEN.usfm`. Show the full path when pointing at a tab, and consider a small mark on standalone ones. _Done:_ Pointing at a tab shows the full path. A standalone tab shows its folder name in gray after the file name, also in the tab list dropdown and in the dialogs, so the user knows which `GEN.usfm` is meant.
- [x] **Decide what a standalone file is when the folder changes.** Tabs stay open when the user switches folders, so a file can become standalone, or stop being it. Suggested: work it out from the current folder each time instead of storing it with the tab. _Done:_ As suggested.
- [x] **Leave standalone files out of folder features.** The folder search covers only the current folder, as now. Future checks between books must skip standalone files, without reporting the missing books as errors. _Done:_ The search still covers only the current folder. There are no checks between books yet; they can use the same list of standalone files.
- [x] **Add tests, and update `Requirements.md`:** a requirement for opening a standalone file, and the wording of section 3, which assumes a folder. _Done:_ Added tests for the UI and the backend, and requirements 5.8 to 5.10. Section 3 is still right, since it is only about folders.

Possible later, not part of this step: a list of recent files, dropping a file onto the window, and opening a file with SwordSmith from the system's file manager.

## 9. App icon and window title

- [x] **Add an app icon.** The app had the default Wails icon. _Done:_ A sword, drawn in `app/appicon.svg` and exported to `app/build/appicon.png`, which the Windows and macOS builds use. It is short and broad so it can be recognized at small sizes. Wayland desktops on Linux only show an icon for apps with a launcher entry, so `bun app/build.ts --install` adds one.
- [x] **Show the active file in the window title.** _Done:_ The title is "GEN.usfm - SwordSmith", or "SwordSmith" when no file is active. Added a test, and requirement 2.3.

## 10. Releases

- [x] **Build releases on GitHub** instead of uploading builds by hand. _Done:_ Pushing a version tag such as `v1.2.0` runs the normal build workflow and then drafts a release with the apps and a list of changes. Someone still has to publish the draft, so a bad build never goes out by itself. Added a Linux build, and the macOS app now also runs on Intel Macs. Only the job that drafts the release may change the repository.
- [ ] **Sign the Windows and macOS apps,** so the systems don't warn people who download them. Needs an Apple Developer account, and a certificate or signing service for Windows.

## 11. Character palette

The user should be able to enter characters that their keyboard layout doesn't have. A **character palette** is a grid of special characters in the sidebar panel; clicking one inserts it at the cursor in the USFM editor. The user can edit the collection, and load it from and save it to a file.

**The panel**

- [x] **Add a "Character palette" button to the activity bar,** just below Search. Clicking it shows the palette in the sidebar panel, the same way the Files and Search buttons work. _Done:_ Done as described.
- [x] **Draw an SVG icon for the button** that looks like foreign characters, for example two letters from different scripts. Draw it as paths in `shell-icons.tsx`, in the same line style as the other icons, so it doesn't depend on installed fonts and works in light and dark colors. Check that it can be recognized at 18px. _Done:_ `CharactersIcon`, the Chinese 文 and the Hebrew א, checked at 18px.
- [x] **Show the characters in a grid** that scrolls when it doesn't fit. Pointing at a character shows its Unicode code, such as U+02BC, since many look alike. Combining marks need something to sit on, such as a dotted circle, and invisible characters need a label. _Done:_ `components/character-palette`. Invisible characters show a short name such as ZWJ, or their code.
- [x] **Insert the clicked character at the cursor** of the active file's editor, replacing any selected text. The editor keeps the focus, so the user can go on typing. It must count as a normal edit: one undo removes it, the tab becomes unsaved, and other tabs showing the same file update. Disable the grid when there is no editor to insert into: no file open, the settings page, or only the preview showing. _Done:_ Each pane tells the shell how to insert into its editor, or that it has none. Every insertion is its own undo step.

**The file**

- [x] **Read and write the file format:** a UTF-8 text file that lists the characters with spaces between them. Line breaks also separate characters, so a file edited by hand can be arranged in readable lines; any amount of whitespace counts as one separator. Saving should keep the line breaks that were in the file. Ignore a byte order mark at the start, and refuse files that aren't UTF-8, with a message. _Done:_ `palette-model.ts` keeps the lines of the file, and its kind of line endings.
- [x] **Make one button of whatever stands between two separators.** Some letters are made of several Unicode characters, such as a letter with a combining accent, and must stay together. A combining mark listed on its own gets its own button. _Done:_ A side effect: whitespace characters such as the no-break space cannot be in a palette, since they separate characters.
- [x] **Load a palette from a file and save it,** with "Load", "Save" and "Save as" using the system's file dialogs. Saving without a file yet asks where to put it. Failures show a dialog with the reason, as for USFM files. _Done:_ Canceling the save dialog while closing goes back to the question about unsaved changes, so nothing is lost.
- [x] **Allow palette files in the backend.** `app/internal/files` only allows USFM files and the session file. Allow `characterpalette.txt` in the current folder and files the user picked in a dialog, not every `.txt` file. _Done:_ `internal/files/palette.go` remembers the exact paths that were allowed. USFM files and the session file are refused as palettes, so one cannot be overwritten by mistake.

**Editing**

- [x] **Make the collection editable** in the panel: add characters by typing or pasting them, separated by spaces as in the file, remove them, and change their order. Suggested: an "Edit" button that switches to editing, so a click on the grid never removes a character by accident. Skip characters that are already there. _Done:_ With the "Edit" button. Characters are moved by dragging, or with the arrow buttons.
- [x] **Show when the palette has unsaved changes,** and ask before losing them, as for USFM files: when loading another palette, changing folders or closing the app. _Done:_ On a folder change the app asks only if the palette would really be replaced or closed. "Cancel" keeps it open in the new folder.

**The default palette**

- [x] **Load `characterpalette.txt` from the open folder,** if there is one, as the default palette. Do this when the app starts and when the folder changes, even if the user had loaded another palette. It must not appear in the file list. _Done:_ Opening the same folder again does not load it again.
- [x] **Show no palette when there is no such file.** There is no built-in set of characters. The panel says that no palette is loaded, and lets the user load one or start a new one. "Save" on a new palette suggests `characterpalette.txt` in the open folder. _Done:_ The panel offers "Load" and "New".
- [x] **Keep a palette the user loaded** when they change to a folder without a `characterpalette.txt`. A default palette that came from the previous folder does not stay. _Done:_ The same goes for one they started. It is not remembered after closing the app.

**Finishing**

- [x] **Add tests, and update the docs:** a new section in `Requirements.md`, plus 1.10 (the app opens and changes only USFM files and its settings) and 2.1 (the sidebar is for finding files), which will no longer be right. Add the palette to the activity bar and sidebar panel entries in `UITerminology.md`. _Done:_ Section 17 of `Requirements.md`.

## 12. Review

The user should be able to review the USFM and work through the feedback. A **review** is a file with zero or more **findings**. A finding says what someone noticed, and where. The review file is put in the same folder as the USFM files and names no paths, so it can be shared by simply dropping it into someone else's copy of the folder.

**The file**

- [x] **Read and write review files:** JSON, with the extension `.usfmrev`. Include a format version, and refuse files from a newer version with a message rather than lose what the app doesn't understand. Write it indented and in a fixed order, so version control shows small changes. Suggested form: _Done:_ `components/review/review-model.ts`, described in `ReviewFileFormat.md`. Files with unknown fields are refused too, since saving would lose those fields.

  ```json
  {
    "version": 1,
    "findings": [
      {
        "id": "6f1c2a9e",
        "book": "GEN",
        "chapter": "1",
        "verse": "3",
        "type": "spelling",
        "resolved": false,
        "comments": [
          { "text": "Should this be capitalized?", "author": "Ruth", "date": "2026-12-31T09:30:00Z" }
        ],
        "fix": { "current": "the spirit of God", "proposed": "the Spirit of God" }
      }
    ]
  }
  ```

- [x] **Support four levels of findings:** the whole Bible (no book, chapter or verse), a book, a chapter, or a verse. Leaving out a field means it doesn't apply. Refuse impossible combinations, such as a verse without a chapter. Chapters and verses are text, because USFM has verses such as `3a` and `1-2`. _Done:_ Done as described.
- [x] **Allow `.usfmrev` files in the backend,** in `app/internal/files`. They must be UTF-8, like USFM files. _Done:_ Palettes and reviews share the code in `app/companion.go`, as "companion files".
- [x] **Load the review of the open folder automatically** if it has exactly one. Do this when the app starts and when the folder changes. With several, load none, and list them in the panel so the user can pick one. _Done:_ By the same code as palettes, now `use-companion-file.ts`. A review that the user loaded stays when the folder changes, as for palettes.
- [x] **Export the schema of review files,** so that people can write a review file by hand or make tools that generate them. Use JSON Schema, with a description of every field in the schema itself, so that editors such as VS Code can explain fields, complete them and point out mistakes. Suggested: an "Export schema" button in the review panel, which saves `usfmrev.schema.json` where the user chooses. Allow a `$schema` field in review files, which the app now refuses as unknown, and keep it when saving. Test that the schema and the app accept and refuse the same files, except for rules that a schema can't express, such as unique ids. Link to it from `ReviewFileFormat.md`. _Done:_ `components/review/usfmrev.schema.json`. The button is there without a review too. The tests check the schema against the app's own parser with `ajv`, which is only used in the tests.

**The review panel**

- [x] **Add a "Review" button to the activity bar,** below the character palette, with a quote balloon as its icon: a speech balloon with quotation marks in it. Clicking it shows the review panel in the sidebar. _Done:_ Done as described.
- [x] **Add buttons to load and save a review,** and to start a new one. A new review suggests a name in the open folder. Failures show a dialog with the reason. _Done:_ Suggests `review.usfmrev`. The buttons and the list of files are shared with the palette, in `components/companion-file`.
- [x] **Show when the review has unsaved changes,** and ask before losing them: when loading another review, changing folders or closing the app. The character palette already does this, so share the code where that makes it simpler. _Done:_ The palette and the review can now both need an answer on a folder change, so questions and error messages wait for each other.
- [x] **Add and remove findings.** Suggested: a new finding starts at the verse where the cursor is, and any selected text becomes the current excerpt. The user can change the level and the place. Ask before removing a finding that has comments. _Done:_ The selected text is not used yet; that comes with the fixes. The question about removing is in the panel itself.
- [x] **Edit a finding in the sidebar.** Clicking a finding in the bottom panel shows its details in the review panel, since the bottom panel is too low for comments and excerpts. _Done:_ Done as described.

**The list of findings**

- [x] **Show the findings in the bottom panel,** with tabs to switch between "Errors" and "Findings". The bottom bar was built for more than one tab. Each finding shows its place, type, whether it is resolved, and the start of its first comment. Sort them by place, in the order of the books, with whole-Bible findings first. _Done:_ Done as described.
- [x] **Mark a finding resolved,** and undo that. _Done:_ With a checkbox in the list and in the review panel.
- [x] **Filter by resolved:** include or leave out resolved findings. _Done:_ Resolved findings are shown at first.
- [x] **Filter by type code.** A type is optional, and the codes are up to the user: there is no fixed list. Offer the codes used in the review, and allow choosing several, as well as findings with no type. Upper and lower case count as the same, so `Spelling` and `spelling` are one choice, but each finding keeps the code as it was written. _Done:_ With no type chosen, all are shown.
- [x] **Show how many findings are hidden** by the filters, so a short list isn't mistaken for a finished review. _Done:_ Done as described.
- [x] **Add a way to clear the filters** in one click, so that all findings show again. Suggested: a "Clear filters" button next to the number of hidden findings, shown only when a filter is on. _Done:_ As suggested.

**Moving to the text**

- [x] **Clicking a finding goes to its verse,** opening the file if needed. A chapter finding goes to the start of the chapter and a book finding to the start of the file. A whole-Bible finding only shows its details. A verse inside a bridge such as `\v 1-2` goes to the bridge. _Done:_ A verse is also found as a part, such as `3a` for 3.
- [x] **Only go to USFM files in the review's own folder.** Find the file by its `\id` book code, not its name, using the catalog that the file list already builds. If the review was loaded from another folder than the open one, turn this off and say why, with a button to open the review's folder. _Done:_ Opening the review's folder keeps the review as it is, with any unsaved changes; palettes do the same now. A review that has no file yet goes with the open folder.
- [x] **Say so when the place can't be found:** no file has that book, two files have it, or the chapter or verse is missing. _Done:_ In a line above the list rather than a dialog, so it doesn't get in the way of going through a list.

**Comments**

- [x] **Add, edit and remove comments** on a finding. A finding can have any number of them. It has no separate description: the first comment serves as one. _Done:_ Done early, because a finding without comments says nothing. Empty comments are not saved.
- [x] **Give comments an optional name and date,** since a shared review is hard to follow without them. The name is a setting, empty at first, so the app never puts someone's name in a file without asking. _Done:_ New comments get both, the date always. Changing the text of a comment keeps its name and date. The review panel says where to enter a name while there is none.

**Fixes**

A **fix** is a change that a finding proposes. **Apply fix** makes that change in the text, so the user doesn't have to retype it. Use these names in the app, not "find and replace", which would be confused with replacing text in a search. Each spot that needs a fix gets its own verse-level finding, so each one can be discussed and resolved separately.

- [x] **Let a verse-level finding have a fix:** a current excerpt and a proposed excerpt, shown as a diff with the differing words highlighted. An empty proposed excerpt means removing the text. If a file has a fix on a finding of another level, keep it and show it, but don't offer to apply it. _Done:_ Text selected within one verse becomes the current text of a new finding. A fix without a current text is not saved, and the panel says so.
- [x] **Add an "Apply fix" button,** which replaces the current excerpt with the proposed one within the finding's verse. Only verse-level findings have it. If the excerpt occurs more than once in the verse, the user can step through the places and apply the fix to one or all of them. Match the exact text, including case. A verse runs from its `\v` to the next verse or chapter. _Done:_ After "Apply here", it goes on to the next place.
- [x] **Edit through the editor, never straight on disk,** so an applied fix can be undone and is saved only when the user saves (requirement 1.5). If the file isn't open, open it first. _Done:_ In `use-fixes.ts`. If a tab shows only the preview, its editor appears first.
- [x] **Handle an excerpt that isn't there anymore,** because the text was edited after the review. Say that it was not found, and whether the proposed text is already there. Never replace something that only looks similar. _Done:_ Also leaves alone text that is already part of the proposed text, so "Spirit" is not replaced again in "Holy Spirit". If the text changes while going through the places, the app shows the place again before changing anything.
- [x] **Offer to mark the finding resolved after applying its fix,** but don't do it by itself. _Done:_ With a button below the message.

**Finishing**

- [x] **Add tests, and update the docs:** a new section in `Requirements.md`, plus 1.10 (which files the app may change) and 2.1 (what the sidebar and bottom bar are for). Describe the file format where other tools' authors can find it. Add the review panel, the findings panel and the new buttons to `UITerminology.md`. _Done:_ Section 18 of `Requirements.md`, and `ReviewFileFormat.md` for authors of other tools.

Suggested order: the file format, the panel and the list first, since they are useful without the rest. Then moving to the text, then comments, then fixes. _Everything is done._

Possible later, not part of this step: findings that cover a range of verses, combining the reviews of several people, and marking findings in the editor's text. Replacing text in a chapter, a book or the whole Bible would belong to the search panel, not to reviews.

## 13. Character palette files

Improve how character palettes (section 11) are named and stored. A palette should work like a review: drop the file into the folder with the USFM files, and the app finds it by its extension, whatever its name is.

- [x] **Change the extension to `.charpal`.** The load dialog shows only these files, and saving adds the extension if the user leaves it out. If that changes the name to one that already exists, ask before overwriting it, since the system's dialog only checked the name as typed. _Done:_ `app/save_path.go` adds the extension and asks before overwriting. Answering "No" opens the save dialog again. It takes any extension, so reviews can use it.
- [x] **Change the format to JSON,** still in UTF-8. Include a format version, and refuse files from a newer version, or with the wrong structure, with a message. Suggested form: _Done:_ In `palette-model.ts`, which now keeps a plain list of characters. The panel is unchanged when a file is refused, and the message gives the reason.

  ```json
  {
    "version": 1,
    "characters": ["é", "ñ", "ʼ", "\u0301", "\u00a0"]
  }
  ```

- [x] **Keep files readable for people.** Write combining marks, invisible characters and spaces as codes such as `\u0301`, since they can't be seen or would attach to the quotation mark before them. Write the other characters as they are. The line breaks of a file edited by hand are no longer kept, so the code for that can go. _Done:_ One exception: a combining mark after its own letter is written as it is, because it can be seen there, and codes would make scripts with many marks unreadable.
- [x] **Allow whitespace characters in a palette,** such as the no-break space and the thin space, which the text format couldn't hold. Show a short name on their buttons, such as NBSP, as for other invisible characters. The box for adding characters still separates them by spaces, so also accept codes there, such as `U+00A0`. _Done:_ Codes also work inside a longer entry, such as `eU+0301`. The panel mentions codes while editing.
- [x] **Load any palette in the open folder,** when the app starts and when the folder changes, if the folder has exactly one `.charpal` file. With several, load none, and list them in the panel so the user can pick one, as for reviews. Share the code for this with reviews. _Done:_ The list stays after picking one, so the user can switch. The backend part, `listFiles` in `app.go`, works for any kind of file; the frontend part can be shared once reviews exist.
- [x] **Keep the other rules for changing folders.** A folder without a palette shows none, but a palette that the user loaded or started stays. Decide what happens to that palette when the new folder has several. Suggested: it stays, and the list is still offered. _Done:_ As suggested: it stays, and the list is offered. A palette picked from the list counts as loaded by the user, so it stays too.
- [x] **Keep loading from and saving to any folder.** "Load" and "Save as" must still work anywhere on the computer, whatever folder is open. Only the automatic loading is limited to the open folder. _Done:_ Done as described.
- [x] **Suggest a name when saving a new palette:** `characters.charpal` in the open folder. _Done:_ Done as described.
- [x] **Simplify the backend.** With its own extension, a palette can be allowed by its name, like USFM files, so the list of allowed paths in `internal/files/palette.go` can go. _Done:_ `internal/files/palette.go` is gone. Palettes are read and written like USFM files, and must be UTF-8 too.
- [x] **Drop the old format.** No release has included `characterpalette.txt`, so the app doesn't need to read or convert it. _Done:_ Done as described.
- [x] **Update the tests and docs:** any mention of `characterpalette.txt`, and in `Requirements.md` (_Done:_ also the list of palettes in `UITerminology.md`):
  - the definition of a palette file, and 17.7 to 17.10
  - 17.4: also cover spaces, such as the no-break space
  - 17.6: say that palettes can be loaded from and saved to any folder
  - 17.12: also cover files with the wrong structure or from a newer version

## Leave alone

The Go module is already fast. Its full uncached test run takes 1.6s, including the whole-Bible tests.

## Suggested sequence

The new repo is in place (step 0). Open these pull requests there, each one ticking off its tasks in this file with a short note on what was done:

1. PR 1: remove Ladle, so there is less to migrate.
2. PR 2: replace Deno and npm with Bun and TypeScript 7, running the checks in parallel from the start.
3. PR 3: rearrange the folders into `app/`, with all the UI code in `app/frontend/`. Doing this after the Bun move means one toolchain to reconnect instead of two.
4. PR 4: rename the app to SwordSmith, including the move of saved user data.
5. PR 5: remove the 200ms waits and the leftover wrappers.
6. PR 6: clean up the docs.
