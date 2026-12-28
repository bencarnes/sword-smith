# Build speed and simplicity improvements

Status: the new repo exists (step 0). Steps 1 to 6 have not been started.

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

Start `bencarnes/sword-smith` on GitHub from the `main` branch of `bencarnes/UsfmTools`, keeping every commit and its original ID. This is a separate repo, not a GitHub fork.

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
- [ ] Check the other `UsfmTools` branches for anything still wanted. Only `main` and the tags (`v0.9.0`, `v0.9.0_win`) were copied; other branches can still be fetched from the old repo.
- [x] Run the commands above, then check the commits and tags on GitHub. _Done: `main` and both tags on GitHub match the local repo._
- [x] Run `deno task build` in the new folder to confirm it works before changing anything. _Done: all checks and tests passed._
- [ ] Copy `.claude/settings.local.json` from the old folder if you want the same Claude Code permissions. Git ignores it. Claude Code's saved memory is also tied to the old folder path.
- [ ] Add a note to the `UsfmTools` README pointing to the new repo, then archive the old one on GitHub. Archiving makes it read-only and can be undone.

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

This is mostly a simplification; Ladle is not what makes the build slow.

- [ ] Delete the 9 `*.stories.tsx` files (634 lines) and `.ladle/` in `packages/usfm-controls/`.
- [ ] Delete `vite.config.ts`, `tailwind.config.js` and `postcss.config.js` in `packages/usfm-controls/`. The app has its own Vite and Tailwind config.
- [ ] In `packages/usfm-controls/deno.json`, remove the `ladle` and `ladle:build` tasks and the `@ladle/react`, `vite`, `@vitejs/plugin-react`, `tailwindcss` and `autoprefixer` imports.
- [ ] Remove the `@lezer/lr` import too, after confirming it is unused (no direct imports were found in `src`).
- [ ] Regenerate `deno.lock`, if this lands before the Bun migration.
- [ ] In `build.ts`, remove the `node_modules` cleanup, which exists only for Ladle.
- [ ] Move `fixture-host.ts` and `sample-bsb-genesis-usfm.ts` into `tests/`, and drop `createFixtureUsfmShellHost` and its options type from the public exports. With the stories gone, only `usfm-shell.test.tsx` uses them.
- [ ] Update `AGENTS.md`, `README.md` and `packages/usfm-controls/README.md`.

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

- [ ] Replace the `deno.json` files, `deno.lock` and `package-lock.json` with `package.json` workspaces and `bun.lock`. Step 3 reduces these to a single `package.json`.
- [ ] Add `@testing-library/dom` as an explicit dependency.
- [ ] Use TypeScript 7 for all type checks, with a `tsconfig.json` covering the UI packages.

**Tests**

- [ ] Swap the `@std/testing` and `@std/expect` imports for `bun:test` in all 29 test files and `deno-test-setup.ts`, and rename that file.
- [ ] Replace `spy` with a small helper or Bun's `mock`. Bun's mock records calls in a different shape, so those assertions would change.
- [ ] Replace `Deno.readDir` and `Deno.readTextFile` in three `usfm-model` tests with `node:fs/promises`.
- [ ] Preload `dom-setup.ts` in `bunfig.toml`. Without it, 68 tests fail because Testing Library loads before the DOM exists.
- [ ] Run tests with `bun test --parallel`, which also isolates each file.

**Build**

- [ ] Port `build.ts` and `apps/bible-edit/build.ts` to Bun, and replace the `deno task` commands with package scripts.
- [ ] Run the UI tests, type checks and Go checks in parallel.
- [ ] Cover the app as well. The build currently skips the BibleEdit frontend type check and its Go vet and tests.
- [ ] Point the install, build and dev commands in `wails.json` at Bun. Run Vite with `bun --bun` so it does not need Node.
- [ ] Replace `deno lint`, since Bun has no linter. Biome and Oxlint are candidates; neither has been tried here.
- [ ] Update `AGENTS.md` and the READMEs.

Keep Vite for bundling. Wails' dev mode and the Tailwind setup already work with it, and Bun's own bundler would add risk for little gain.

### Check during the migration

- [ ] **An extra error message.** Bun logs a CodeMirror "Calls to EditorView.update are not allowed while an update is in progress" error twice per run, although every test passes. Deno's output does not show it. The trace points to happy-dom's simulated text selection, but the trial also resolved fresh package versions, so find the cause before dismissing it.
- [ ] **The full app.** `wails build` and `wails dev` have not been tried with Bun.
- [ ] **Other platforms.** The trial ran only on Linux, not Windows or macOS.
- [ ] **Editor support for TypeScript 7,** and any tool that uses TypeScript's JavaScript API.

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

- [ ] Move `apps/bible-edit/` to `app/`, including its `frontend/` folder.
- [ ] Merge `usfm-controls` and `usfm-model` into `app/frontend/`, with one `package.json`, `tsconfig.json`, Vite config and Tailwind config.
- [ ] Replace the `@usfm-tools/controls` and `@usfm-tools/model` imports with relative ones, then delete the matching Vite aliases.
- [ ] Delete the hand-maintained 168-line type file, `usfm-controls.d.ts`. The UI source passes TypeScript 7 on its own, but has not been checked under the app's stricter settings.
- [ ] Remove package exports that nothing uses any more.
- [ ] Delete the empty `apps/` and `packages/` folders.

**Update the paths**

- [ ] In `app/go.mod`, change the `replace` path to `../usfm-parser-go`.
- [ ] The build scripts, the stylesheet import in `main.tsx`, the root `.gitignore` and Tailwind's content paths.
- [ ] `AGENTS.md`, `UITerminology.md` and the READMEs, including the one in `usfm-parser-go/`.

The Bible corpus paths in the tests should not need changing: `app/frontend/tests/` is as deep as `packages/usfm-model/tests/`, and the Go module does not move.

**Check**

- [ ] All tests and type checks pass, and both `wails build` and `wails dev` work. The new layout has not been tried.
- [ ] The build creates `app/frontend/dist` before running Go checks on the app. It is git-ignored, and Go fails to compile when an embedded folder is missing. This is already true today.

Use `git mv` and keep behaviour changes out of this PR, so Git tracks the moves and the diff stays easy to review. Merge or close other open branches first, since moving this many files will cause conflicts.

**Trade-off:** a single package no longer enforces the boundary between the reusable controls and the app. If the controls should be published separately one day, keep `src/components/` from importing `src/app/`.

## 4. Rename the app to SwordSmith

Use `SwordSmith` where users see the name and in the file names that use `BibleEdit` today. Use `sword-smith` for packages and commands. The app folder stays `app/`.

**App name**

- [ ] Window title in `main.go` and page title in `frontend/index.html`: `SwordSmith`.
- [ ] `wails.json`: `name` to `sword-smith` and `outputfilename` to `SwordSmith`.
- [ ] The app's build script: the binary names it reports (`SwordSmith`, `SwordSmith.exe`, `SwordSmith.app`).

**Code names**

- [ ] `go.mod`: module path to `github.com/usfm-tools/sword-smith`, plus the two imports in `app.go`.
- [ ] `frontend/package.json`: `name` to `sword-smith-frontend`, then update the lockfile.
- [ ] The `build:bible-edit` command, or its replacement after the Bun move: `build:sword-smith`.
- [ ] Mentions in code comments, `AGENTS.md`, `UITerminology.md` and the READMEs, including the one in `usfm-parser-go/`. Leave completed entries in `todo.md` as history.

- [ ] Mentions of `UsfmTools` as the repo name: `README.md`, `AGENTS.md`, the root build script's output and the author in `wails.json`.

**Saved user data**

The app stores its current folder, recent folders and theme in `BibleEdit/BibleEdit_Session.json` under the user's config folder (`~/.config` on Linux). Renaming the path without a migration would make the app start as if newly installed.

- [ ] Change the path to `SwordSmith/SwordSmith_Session.json`: the folder name in `app.go`, and `SessionFileName` in `internal/files/access.go` with its tests.
- [ ] On startup, if the new file is missing and the old one exists, copy the old one to the new path. Leave the old file in place, so an older build still works.
- [ ] The file-access rules allow only the exact session file name, so let the migration read the old name without allowing it generally.
- [ ] Test three cases: only the old file exists, both exist (the new one wins), and neither exists.

**Check**

- [ ] `git grep -niE "bible-?edit"` finds only the migration code, its tests, and this plan and past entries in `todo.md`.
- [ ] The app starts with its previous folder, recent folders and theme.
- [ ] Old `BibleEdit` binaries in the git-ignored `build/bin/` are removed, so they are not run by mistake.

The `usfm-parser-go` module keeps its name.

## 5. Remove the test waits and leftovers

- [ ] **Remove the fixed 200ms wait after each test.** The shared test setup (`deno-test-setup.ts` today) applies it to 48 tests across 6 files, about 9.6s of sleeping in total, and 25 of those tests are in `UsfmShell`. All tests passed without it in one Bun run, but clean up the pending timers properly rather than just deleting it, or tests may become flaky.
- [ ] **Remove the `.sh` wrappers** if the package scripts make them redundant.

## 6. Clean up the docs

Steps 1 to 5 each update the docs they affect, so the docs are never wrong in between. This last pass combines what is left and catches contradictions.

- [ ] **Combine the package READMEs.** Merge the `usfm-controls` README (467 lines) and the `usfm-model` README (82 lines) into a shorter `app/frontend/README.md`. Drop the parts that describe a public library API, since the code is now internal to the app.
- [ ] **Read every doc from start to finish:** `README.md`, `AGENTS.md`, `UITerminology.md`, `app/README.md`, `app/frontend/README.md` and `usfm-parser-go/README.md`. Fix anything outdated, repeated or contradictory, and check the links between them.
- [ ] **Try the commands** in those docs, and fix any that fail.
- [ ] **Search for leftovers:** `git grep -niE "deno|ladle|storybook|npm|usfm-model|usfm-controls|apps/|packages/|bible-?edit|UsfmTools"`. Matches are fine in `todo.md`, the session file migration and references to the npm registry. "Deno" also matches ordinary words in the Bible text, such as "denounce".
- [ ] **Keep finished `todo.md` entries as they are.** They are history, so old names and paths in them are correct.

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

# USFM editor typing performance

Fixes to reduce lag when editing large books (e.g. Psalms), especially with the preview pane open.

## Todo

- [x] **Stop full parsing in `UsfmPane` on every keystroke** — `firstBookFromUsfm` calls `parse(usfm)` whenever `value` changes (~16 ms on Psalms). Replace with a lightweight `\c` marker scan, cached/incremental marker list, or debounced refresh separate from editor `onChange`.
- [x] **Stop lifting the full document string to React on every keystroke** — keep document state in CodeMirror; debounce or ref-sync to the workspace model for save/dirty tracking only.
- [x] **Unify validation** — share one debounced full-document parse between the CodeMirror linter and the shell errors panel instead of two independent parses (~250–300 ms apart).
- [x] **Pause scroll sync while typing** — defer split-pane scroll sync until typing idle, or sync only on explicit scroll; avoid `querySelectorAll` over the full preview DOM every ~120 ms while the cursor moves.
- [x] **Incremental syntax highlighting** — avoid full-document lexer passes and decoration rebuilds on every pause; scope to viewport or use incremental tokenization.

## Context

Preview HTML regeneration is debounced (700 ms) in split mode, driven from the live editor buffer (not the React value lift). Scroll sync is paused during typing and resumes after 500 ms idle. Workspace model updates are debounced (500 ms) while dirty state is marked immediately; save — and editor unmount — flush the buffer first. Syntax highlighting classifies only the visible viewport (plus margin) with a single in-flight latest-wins request (no fixed debounce). Validation is pushed by the language engine after each analysis and feeds both the errors panel and editor squiggles.

## Key files

- `packages/usfm-controls/src/components/usfm-pane/UsfmPane.tsx`
- `packages/usfm-controls/src/components/usfm-editor/UsfmEditor.tsx`
- `packages/usfm-controls/src/components/usfm-editor/codemirror-usfm.ts`
- `packages/usfm-controls/src/components/usfm-shell/UsfmShell.tsx`
- `packages/usfm-controls/src/components/usfm-pane/scroll-sync.ts`

# Rewrite parser in GO

I want to rewrite the USFM parser using GO lang. I want to keep the old parser for reference, but not include it in the final build. I want the new parser to be runnable as a standalone CLI tool and also includable as a GO library. I want the bible-edit app to include that library use it to find errors, do syntax highlighting, and provide intellisense (basically things the old parser is used for). I want the new parser to be modeled after the way the LSP protocol works except much simpler and tailored to the needs of USFM editing (e.g. we don't need a go-to-definition feature). Like the LSP protocol, the new parser engine should keep a copy of the text and stay in sync with the editor. Like the LSP, the new parser engine should run asynchronously. Unlike the LSP protocol, the new parser engine be integrated with the editor via the js/go integration mechanism in Wails and via regular function calls (not JSON-RPC).

I want the new parser engine to have good unit tests and good documentation in a README.md.

Ask clarifying questions as needed.

## Todo

### Scaffolding

- [x] **Create the Go module** — new Go module at `usfm-parser-go/` (top-level; `packages/` is for JS packages) separate from the `bible-edit` app so it is usable as a standalone library. Layout: `pkg/` (or root packages) for the library, `cmd/usfm/` for the CLI. Wire `go vet` / `go test` into `build.sh`.
- [x] **Keep the old TS parser for reference only** — leave `packages/usfm-parser/` in the repo but remove it from the workspace build/check/test pipeline (and eventually from `usfm-controls`/`usfm-model` imports) so it is not part of the final build. _Done: excluded from `build.sh` and root `deno.json` check/test tasks; README banner added. It stays a workspace member so remaining imports resolve; dropping it from the final app bundle happens when the "Switch features over" / preview-rendering items remove the last imports._

### Core parser (Go library)

- [x] **Port the grammar** — translate `packages/usfm-parser/src/grammar.ts` (marker definitions, nesting rules, attributes) into Go data structures. _Done: `usfm-parser-go/grammar/` with all grammar.test.ts cases ported._
- [x] **Port the lexer** — tokenizer equivalent to `lexer.ts`, producing tokens with byte/UTF-16 position info suitable for editor integration. _Done: `usfm-parser-go/lexer/`; all lexer.test.ts cases ported plus UTF-16 tests; token streams verified byte-identical to the TS lexer across all 66 BSB books (differential tool kept at `internal/lexdump`)._
- [x] **Port the parser and AST types** — equivalent of `parser.ts` / `types.ts`; error-tolerant parsing (never panic on malformed input, collect diagnostics instead). _Done: `usfm-parser-go/parser/` + flat `Node` AST in the root package; all parser.test.ts cases ported; ASTs and error lists verified identical to the TS parser across all 66 BSB books (`internal/astdump`)._
- [x] **Diagnostics** — structured errors/warnings with ranges and codes, matching what `language-service/diagnostics.ts` surfaces today. _Done: `usfm-parser-go/diagnostics/` plus diagnostic codes on `ParseError`; verified against the TS `getDiagnostics` on synthetic inputs (columns differ only where the TS lexer's attribute-rewind bug misreports positions — Go is correct there)._
- [x] **Unit tests** — table-driven tests for lexer, parser, and diagnostics; port the existing TS parser test cases; run the Berean Standard Bible corpus tests (`packages/usfm-parser-integration-tests/`) against the Go parser. _Done: unit tests landed with each ported package; corpus tests ported to `usfm-parser-go/integration/` (all 66 books, zero errors, full Bible parses in ~0.25 s). Includes `BenchmarkParsePsalms` (~24 ms, ~80k allocs on the dev machine — similar to TS's ~16 ms; allocation-reduction headroom exists if the perf revisit needs it)._

### Engine (LSP-like, simplified)

- [x] **Document store with sync** — engine keeps its own copy of each open document; API modeled on LSP lifecycle: `Open`, `ApplyChanges` (incremental edits with ranges + version numbers), `Close`. _Done: `usfm-parser-go/engine/store.go`; edits are `{from,to,text}` batches in UTF-16 offsets addressing the pre-batch document (CodeMirror `iterChanges` convention), version-gated, atomic on error, mutex-guarded (tested with `-race`)._
- [x] **Async processing** — parsing/analysis runs off the caller's goroutine; results are versioned so stale results can be discarded; debounce/coalesce rapid edits. _Done: `usfm-parser-go/engine/engine.go`; per-document worker goroutine, capacity-1 dirty signal coalesces edits (always analyzes the latest snapshot), optional debounce window, version-stamped `Analysis` (AST + diagnostics) delivered via `OnAnalysis` with monotonic versions — stale results are dropped, close discards in-flight work._
- [x] **Feature requests** — tailored to USFM editing needs (no go-to-definition): diagnostics (push or pull), semantic tokens / syntax classification for a range or viewport (replaces `language-service/classifier.ts`), completions for markers and book codes (replaces `language-service/completions.ts`), and whatever else `language-service/service.ts` currently provides (e.g. chapter/verse structure for the outline/preview). _Done: `engine/features.go` — `Diagnostics` (pull; push already via `OnAnalysis`), `Classify`/`ClassifyRange`, `Completions` (markers ported + book codes added), `Structure` (book/chapter outline replacing usfm-model's chapter listing). Classifier verified byte-identical to TS across the BSB corpus (`internal/classdump`)._
- [x] **Engine unit tests** — cover document sync (out-of-order versions, incremental edits), cancellation/staleness, and each feature request. _Done: 40+ tests across `store_test.go`, `engine_test.go`, `features_test.go`, and `coverage_test.go` — version gating, batch edits, UTF-16 edge cases, coalescing, monotonic delivery, close/reopen staleness (in-flight results from a previous open are discarded), pull-lag semantics, range clamping (verified against TS), and a whole-engine concurrency stress test; all run under `-race`._

### CLI tool

- [x] **`usfm` CLI** — standalone binary using the library: at minimum `check` (parse a file/dir, print diagnostics, non-zero exit on errors); consider `parse --json` for AST dumps to help debugging and test fixtures. _Done: `cmd/usfm` with `check [path ...]` (files, recursive dirs, `-` for stdin; compiler-style `file:line:col: severity: message [code]` output, 1-based positions; exit 1 on error diagnostics, 2 on usage/I/O problems) and `parse [-compact] <file|->` (JSON ParseResult dump, always exit 0). Unit tests in `cmd/usfm/main_test.go`; already covered by `go vet`/`go test ./...` in build.sh; BSB corpus checks clean in ~0.2 s._

### Wails integration (bible-edit)

- [x] **Bind the engine into the app** — add the engine to `apps/bible-edit` (Go dependency on the parser module, e.g. via `go.work` or a replace directive), expose bound methods on the app struct (regular function calls, not JSON-RPC), and push async results (diagnostics) to the frontend via Wails events. _Done: dependency via `replace` directive in `apps/bible-edit/go.mod`; new bound struct `UsfmService` (`usfm.go`) with `OpenDocument`/`ApplyChanges`/`CloseDocument` lifecycle plus `GetDiagnostics`, `GetStructure`, `ClassifyDocument`, `ClassifyRange`, `GetCompletions`; engine runs with zero debounce (engine-side coalescing) and pushes `{id, version, diagnostics}` as the `usfm:analysis` Wails event (AST never crosses the bridge). Unit tests in `usfm_test.go` (push on open/edit, stale-version rejection, close semantics, each pull) pass under `-race`; wailsjs bindings regenerated (`frontend/wailsjs/go/main/UsfmService.*`, models for `engine`/`usfm` namespaces). Note: the event payload type isn't in generated models (Wails only generates types reachable from bound signatures); the frontend adapter should type it as `{id: string} & DiagnosticsResult`._
- [x] **Frontend adapter** — implement the `usfm-controls` `language-service/protocol.ts` interface backed by the Wails bindings, keeping editor edits in sync with the engine (forward CodeMirror change sets as incremental updates). _Done: `protocol.ts` gained the stateful `UsfmLanguageClient` interface (open/applyChanges/close lifecycle, versioned pulls, `onAnalysis` push) plus result types; `language-service/document-sync.ts` provides `changesFromChangeSet` (CodeMirror `iterChanges` → `DocumentChange[]`) and `DocumentSync` (fire-and-forget ordered queue, enqueue-time version assignment, self-healing reopen on rejected updates — stale queued batches are rejected by the engine's version gate rather than double-applied; tested in `tests/document-sync.test.ts` incl. the convergence case). The Wails-backed implementation is `apps/bible-edit/frontend/src/language-client.ts` (`createWailsLanguageClient`), mapping bindings 1:1 and fanning out `usfm:analysis` events; frontend `usfm-controls.d.ts` shim updated (also fixed pre-existing missing `UsfmShellHandle`), `npx tsc --noEmit` clean, vite build OK. Wiring the editor/features onto this client is the next item._
- [x] **Switch features over** — errors panel + squiggles, syntax highlighting, and intellisense/completions in the editor all served by the Go engine; remove the TS parser from the `usfm-controls`/`usfm-model` runtime paths. _Done: all three features now flow through the injected `UsfmLanguageClient`. Each mounted `UsfmEditor` owns one engine document (unique id, opened/closed on mount/unmount) and forwards CodeMirror change sets via `DocumentSync`; viewport classification and completions are content-free requests ordered after pending edits (`DocumentSync.request`); diagnostics are engine-pushed — the editor applies squiggles itself and lifts them per tab to the shell errors panel (`onTabDiagnostics`), replacing the shell's 300 ms debounced validation entirely. Engine positions carry UTF-16 offsets used directly as CodeMirror positions (`posToOffset`, `onSelectDiagnostic`). `UsfmShell`/`UsfmPane`/`UsfmEditor` take a `languageClient` prop; bible-edit injects the Wails client (App.tsx), so in the app every parse runs in Go. Without injection, a new `createLocalLanguageClient()` (TS-service-backed, same versioned semantics, 150 ms analysis debounce) keeps stories/tests/library use working — it and the `usfm-model` preview/chapter consumers are the TS parser's remaining runtime imports, removed by the preview item. Tests: `local-client.test.ts` added; full controls suite (28 files), frontend tsc/vite, root build.sh all pass._
- [x] **Preview HTML rendering via the Go engine** — move `usfm-model`'s preview rendering (`render-preview-html.ts`) and the other `usfm-model` parser consumers (chapter lists, book picker) onto the new parser, e.g. an engine request that returns preview HTML (or the structure needed to render it) for the current document. _Done: `usfm-parser-go/preview/` ports the publication view model + HTML renderer (verified **byte-identical** to the TS renderer across all 66 BSB books × both verse-per-line modes; differential tool kept at `internal/previewdump`). Exposed as `preview.Render(text, Options)`, `Engine.RenderPreview(id, opts)`, and the Wails binding `RenderPreviewText`; protocol gained `renderPreview(text, options)` — deliberately text-based (not document-id) because the preview renders debounced snapshots and must work in preview-only view mode where no editor/engine document is mounted (revisit under the perf items). `UsfmPreview` now fetches HTML from the language client asynchronously (stale-render guard; local TS fallback otherwise), so in bible-edit preview parsing+rendering runs in Go off the UI thread. Chapter lists in the app path were already parser-free regex scans (perf work); `UsfmBookPicker`/`buildUsfmBookPickerGroups` and the BookNode helpers turned out to be story/library-only — not in the app runtime path. Tests: Go preview unit tests (ports of both TS test files) + engine/binding tests; all repo suites pass._

### Docs & cleanup

- [x] **README.md for the Go module** — architecture overview (library / engine / CLI), the LSP-like protocol (document sync, versioning, feature requests), how to use it as a library, CLI usage, and how bible-edit integrates it. _Done: `usfm-parser-go/README.md` covers the package layout, the UTF-16/byte position model, library examples (parse/diagnostics/preview), the engine's LSP-like protocol (lifecycle, version gating, edit-batch convention, coalescing, push vs pull, per-feature request table), CLI usage and exit codes, the bible-edit integration path (bindings → `usfm:analysis` event → frontend adapter/DocumentSync, incl. the TS fallback), the three-layer testing story (unit / BSB corpus / byte-identical differential dumps), and the inherited-quirk fidelity notes. `doc.go` package list updated to include `preview`; README commands verified to run._
- [x] **Update repo docs** — `AGENTS.md` / root `README.md`: new package layout, Go toolchain requirement, build commands. _Done: root README rewritten around the three top-level areas (packages/ workspace, usfm-parser-go module, apps/bible-edit) with updated diagram/table (usfm-parser + its integration tests marked reference-only), Go 1.22+/Wails/npm requirements, and accurate build.sh / per-area commands. AGENTS.md updated to match: layout incl. bibles/ corpus and todo.md, command table (Go vet/test/race, CLI, app build, `wails generate module`), corrected dependency/coverage notes (root check/test = model + controls only), plus new notes on the language-client protocol/fallback, the byte-identical differential-testing invariant, and the bible-edit npm/vite frontend + hand-maintained `usfm-controls.d.ts` shim. bible-edit README's stale Layout section updated and a "USFM engine" section added (UsfmService binding, `usfm:analysis` push, bindings regeneration)._

### Performance revisit

- [x] **Re-evaluate the existing debounce/throttle layers** — the perf work above (see "USFM editor typing performance") added debouncing because parsing was synchronous and on the UI thread: 300 ms validation debounce, 500 ms workspace model sync, 1.5 s preview HTML regeneration, scroll-sync pause while typing, viewport-only highlighting. With parsing async in Go, decide per feature whether the debounce still earns its latency or should shrink/go away. _Done — the deciding question per layer was whether the debounce guards parsing (now off-thread) or UI-thread work that asynchrony does not remove (React re-renders, DOM measurement/swaps, bridge payload size). **Removed:** the 100 ms highlight debounce — `usfmHighlighter` now keeps at most one classify request in flight, latest-wins: latency is one engine round trip, request volume self-clocks to round-trip time during bursts, and responses that arrive after a mid-flight edit/scroll are discarded and refetched (no stale application). **Shrunk + decoupled:** split-mode preview regeneration 1.5 s → 700 ms, now driven from the live editor buffer on document-change notifications instead of stacking on the 500 ms value lift (idle-to-preview ~2 s → ~0.7 s); the debounce itself stays because each refresh still ships the full document to the client and swaps the full-book preview DOM. External `value` replacements still reach the preview (they flow through the editor as document changes); value-lift echoes no longer trigger redundant renders. **Kept:** 500 ms value lift (guards React re-renders), 300 ms nav-marker scan (UI-thread scan; the "Move the chapter-marker scan to the engine" follow-up retires it), 500 ms scroll-sync typing idle + 120 ms viewport/scroll reads (DOM measurement), and the local TS client's 150 ms analysis debounce (that fallback still parses on the UI thread). The shell's 300 ms validation debounce was already gone (engine push). Also fixed while there: `UsfmEditor` no longer materializes `doc.toString()` on every keystroke (deferred to debounce emission), and a pending debounced `onChange` is flushed instead of dropped on unmount — dropping it lost the last ≤500 ms of edits when a view-mode switch remounted the editor._
- [x] **Prefer engine-side coalescing over frontend debouncing** — forward edits to the engine immediately (cheap sync of the document copy) and let the engine coalesce/cancel stale parses by version; the frontend then just applies whatever versioned results arrive, instead of gating requests with timers. _Done: edits were already forwarded immediately (DocumentSync), diagnostics push-applied, and highlighting latest-wins (previous item); this item converted the last timer-gated request — the split-pane preview, which shipped the full document text over the bridge per refresh. The protocol gained `renderPreviewDocument(id, options) → PreviewResult {version, html}`, served by the existing `Engine.RenderPreview` through the new `RenderPreviewDocument` Wails binding (bindings regenerated) and by the local TS client. `UsfmEditor` reports its engine document id via a new `onDocumentIdChange` prop; `UsfmPane` passes it to the split-mode `UsfmPreview`, which prefers the document-id render and falls back to text if the document closes mid-request (and stays text-based in preview-only mode, where no engine document exists — that ownership question remains with the chapter-scan follow-up). The 700 ms preview timer stays deliberately: it gates the full-book DOM swap, not the request. The request is now a handle, and the engine renders its own synced copy — which includes all edits forwarded up to render time, so the rendered snapshot is never staler than the debounced trigger. Tests: Go binding test (`TestRenderPreviewDocument`), local-client test, full controls suite, frontend tsc + vite build all pass._
- [x] **Watch the new costs asynchrony introduces** — Wails bridge call overhead per keystroke, serialization of large results (semantic tokens, preview HTML), and stale-result flicker (e.g. squiggles or highlights lagging the text); batch or range-scope results where needed. _Done — audited each named cost; one fix fell out. **Bridge calls per keystroke:** 1× `ApplyChanges` (payload = the edit batch, bytes), at most one in-flight `ClassifyRange` (viewport-scoped, latest-wins — during fast typing roughly one per round trip, not per keystroke), and ≤1 coalesced `usfm:analysis` push; while typing nothing else crosses the bridge (preview only at 700 ms idle and by id, completions only inside `\\...` prefixes). ~2–3 small IPC messages per keystroke — no batching needed. **Large results:** semantic tokens are already range-scoped (viewport + margin, tens of KB worst case; could halve by dropping the unused line/column/byte fields — frontend reads only `offset` — if end-to-end profiling says it matters); preview HTML is full-book by nature but debounced and id-requested, with the DOM swap as the real cost (profiled in the next item); diagnostics pushes are whole-doc and proportional to error count — fine for real books, worth remembering that a pathological non-USFM file pushes its thousands of errors per analysis. **Stale-result flicker:** highlighting (skip-if-dirty refetch) and preview (generation guard + engine-copy render) were already handled; the remaining case was squiggles/errors: `UsfmEditor` applied every `usfm:analysis` push, so an analysis of version N landing after the editor had forwarded N+k painted pre-edit offsets, fighting CodeMirror's own (correct) mapping of the existing squiggles through the edits. Now gated: pushes older than `DocumentSync.version` are skipped — safe because the client is guaranteed to re-analyze after every edit, so a push at the forwarded version always follows. Covered by the new `usfm-editor-analysis.test.tsx` (stale skipped, fresh applied, other-document pushes ignored); full suites + frontend tsc pass. Real-world numbers (typing latency, DOM-swap cost, token payload) belong to the end-to-end verification below._
- [*] **Verify performance end-to-end** — profile typing in large books (e.g. Psalms) with the Go engine doing validation/highlighting/preview; confirm it's at least as smooth as the tuned TS setup before deleting the old optimizations. _First manual run (PSA.usfm, split mode, `wails dev` on the Chromebook) failed badly: typing grew increasingly janky and the caret jumped to the start of the book, inserting keystrokes there. Root causes found and fixed: **(1) stale-echo race in `UsfmEditor`** — the external-`value` effect runs after paint, so under main-thread congestion the next debounced emission could land before the previous echo's effect ran; the stale echo was then misread as an external change and dispatched as a full-document replace (reverting the newest edits, caret → 0 — the data corruption the user saw). Now guarded by an `echoPending` flag: while an emission is round-tripping, differing `value` props are skipped until the fresh echo clears the flag (test: "ignores stale value echoes..."). **(2) Preview swap congestion** — at 700 ms the full-book innerHTML swap + layout (seconds on software-rendered WebKitGTK) fired at every between-sentences pause; debounce restored to 1500 ms, and `.usfm-chapter` now gets `content-visibility: auto` so a swap lays out only on-screen chapters. **(3) Scroll-sync ping-pong** — preview→editor sync ran un-debounced on every preview scroll event (forced layout + 290 KB scans) and the swap's scroll perturbation could drag the editor to the book start via `scrollTop = 0` fallbacks; now debounced (120 ms), paused while typing (500 ms, mirroring the other direction), suppressed for 300 ms after a swap, and the preview's scroll position is restored after each swap (`UsfmPreview.onRendered`). Note `wails dev` also runs React StrictMode/dev builds — retest should compare against the production build. A WebKit Inspector timeline of laggy two-tab typing (37 s) then pinpointed the dominant cost: **style recalculation, 13.2 s total with four individual 3.1–3.4 s recalcs** at typing pauses — each preview refresh replaced the full-book innerHTML, forcing WebKit to restyle the entire freshly inserted subtree (× two tabs); script totaled only ~5 s (mostly 18 × ~250 ms Wails `message` handlers carrying the HTML). Fix: `UsfmPreview` now applies HTML through `preview-dom.ts` (`applyPreviewHtml`) — successive renders are diffed as string chunks on the renderer's stable boundaries (errors aside / article head / one chunk per `section.usfm-chapter`) and only changed sections' DOM is swapped, so typing restyles one chapter instead of the whole book; the errors aside is its own swap unit (transient unknown-marker errors while typing don't force full swaps); full-swap fallback on head changes, chapter-count changes, or multi-book documents. Tested in `preview-dom.test.ts` incl. DOM-identity reuse and byte-equality with a plain innerHTML swap. Remaining known cost (acceptable, revisit only if felt): the full HTML string still crosses the bridge per refresh, twice when two tabs show the same book — dedupe by document version would halve it. Second manual finding: with the same book open in two tab groups, edits stopped syncing to the other tab — a regression from the echo guard: deactivating a tab flushes its editor, and a *clean* flush emitted a no-op change that armed the guard with an echo that could never arrive (`workspaceSetTabValue` ignores identical values → no re-render), so the stuck guard then dropped all cross-tab `value` updates. Fixed by never emitting content equal to the last emission (`emitChangedDocument` guards all emission paths — timer, immediate, flush, unmount), restoring the guard's invariant that armed ⇒ echo inbound; regression test "a clean flush emits nothing…" added. Third manual finding: with the same book in two tab groups, the *second* tab's syntax highlighting landed on seemingly random letters. Every headless layer proved exact under differential tests (Go range-classify rebase on real PSA incl. non-ASCII — kept as `engine/classify_psa_diff_test.go`; the full-replace store pipeline; JSON position contract; local-client twin-editor sync — kept as `usfm-editor-twin-sync.test.tsx`), which narrowed it to the untestable layer: the receiving tab was the only place shipping the whole ~290 KB book over the Wails bridge (a full-document replace per 500 ms cross-tab echo), with `DocumentSync` swallowing any bridge failure silently — a failed replace + failed silent reopen leaves the engine copy frozen on old text, and classify offsets against frozen text look exactly like random-letter highlights. Fixed at the source: the external-value apply now dispatches a minimal prefix/suffix-trimmed edit instead of a full replace (bytes instead of the book per echo; decorations/caret/scroll survive in the receiving tab), and `DocumentSync` now logs rejected updates and failed reopens to the console instead of dying silently. Awaiting a re-run of the manual test plan._

### Follow-ups

- [x] **Share one engine document per file across tabs** — replace one-document-per-editor with shared document sessions: `language-service/document-sessions.ts` (`createDocumentSessionManager`) keeps one client document per document key (file id), refcounted by attached editor views. Edits made in any view are forwarded to the engine once and to sibling views synchronously (CodeMirror split-view pattern: sibling transactions carry an annotation so they are not re-forwarded, don't mark dirty/emit onChange, and stay out of the receiving view's undo history via `addToHistory: false`). Late joiners adopt the session's authoritative text (the workspace copy can lag the live sibling buffer by the value-lift debounce). Cross-tab convergence is now synchronous instead of via the 500 ms debounced value echo (the echo remains for workspace bookkeeping — save/dirty — and arrives as a no-op); the same book in two tabs is parsed once per edit instead of twice. `UsfmShell` creates the manager from its language client and threads it via workspace (`documentKey = tab.fileId`) → pane → editor; editors without a manager get a private session (previous behavior — stories/library unchanged, and the bible-edit app needed no changes). Both panes of a shared file report the same document id, so the preview renders the same engine copy. Tests: `document-sessions.test.ts` (single open, forward-once + sibling fan-out, refcounted close, left-view isolation, monotonic versions) and a shared-session twin-editor test (synchronous convergence both directions, minimal single client apply per edit, undo isolation, highlighting intact, echo no-op). Manual testing then caught a revert fight: the non-emitting tab's external-value path treated delayed value echoes (stale whenever the user typed during the echo's React round trip) as external changes and "corrected" its buffer backward, deleting the newest keystrokes in both tabs via the session and compounding into typing lag. Fixed: session-managed editors (documentSessions + documentKey set) never apply value-prop changes — the session is the sync channel and the value prop is workspace bookkeeping only; mount-time staleness is already covered by the session's authoritative-text adoption. Regression test: "session-managed editors never apply value-prop changes"._

- [x] **Move the chapter-marker scan to the engine** — `UsfmPane` scanned the document on the UI thread for chapter navigation/scroll sync (`listChapterMarkersInUsfm` / `bookIdMarkerOffsetInUsfm`). _Done: a new `chapter-structure.ts` helper converts the engine's `Structure` result (first book's `\c` positions, `\id` offset, has-id) into the pane's `{markers, bookStartOffset, hasBookId}` shape (`chapterStructureFromEngine`), or falls back to the regex scan (`chapterStructureFromText`). `UsfmPane` now holds the structure in state and refetches it via `languageClient.getStructure(editorDocumentId)` — off the UI thread, reusing the analysis that already runs on every edit — whenever an editor document is mounted (edit/split modes), with a per-run cancel guard for latest-wins. Resolved the design constraint pragmatically, mirroring the preview: preview-only view mode (no mounted editor → no engine document) keeps the in-process regex scan, which is acceptable there because it is off the typing hot path (no editing happens in preview-only mode). The debounced `navSource` remains as the split-mode refetch trigger, so bridge round-trips stay throttled (now its only job — it no longer guards a UI-thread scan). Tests: `chapter-structure.test.ts` (engine-vs-regex agreement across typical/leading-whitespace/no-chapters/no-id/non-ASCII/30-chapter cases, first-book-only, empty) and a new pane test that the chapter list + scroll-sync affordance populate from an injected client (async engine path). Full controls+model suites, frontend tsc, and vite build pass. Note: `usfm-model`'s `listChapterMarkersInUsfm`/`bookIdMarkerOffsetInUsfm` are still imported by the helper's fallback and remain the app's last `usfm-model` parser-free regex path; the TS parser itself is no longer reached for chapter structure in edit/split modes._

- [x] **Drop the TS parser from the app bundle** — the app no longer *runs* TS-parser code (Go engine serves diagnostics/highlighting/completions/preview), but the bundle still *contains* it via static fallback imports: `language-service/local-client.ts` (+ `diagnostics/classifier/completions/service.ts`) and `usfm-controls`' re-exports of `usfm-model` (`renderPreviewHtml`, `buildUsfmBookPickerGroups`, BookNode helpers). To exclude it, either make the local fallback a dynamic import (or a separate entry point stories/tests opt into) and stop re-exporting the parser-backed `usfm-model` API from the package index, or accept the dead weight. Also decide the fate of the story-only `UsfmBookPicker` (its `buildUsfmBookPickerGroups` parses every file). _Done — measured first: the parser was in the 700 kB main chunk, and the premise was partly wrong: the app still **ran** it — `UsfmShell`'s file browser (`buildUsfmFilePickerGroups`) delegated to `buildUsfmBookPickerGroups`, parsing every file's header just to read its `\\id` code. Three fixes: **(1) lazy fallback** — new `language-service/default-client.ts` (`createDeferredLocalLanguageClient`, `sharedLocalLanguageClient`) implements the client by chaining every call on one `import("./local-client.js")` promise (call order preserved; early `onAnalysis` unsubscribes honored); `UsfmEditor`/`UsfmPreview`/`UsfmShell` use it. **(2) entry-point split** — the parser-backed API (`createLocalLanguageClient`, `applyChangesToText`, `UsfmLanguageService`/`createLanguageClient`, `UsfmBookPicker`, `renderPreviewHtml`/`ViewModels`/`PublicationViewModel`/`buildUsfmBookPickerGroups`) moved from the controls index to the new `@usfm-tools/controls/local` entry (a static re-export would have kept `local-client` in the main chunk despite the `import()`); `usfm-model` gained a parser-free `@usfm-tools/model/scan` entry (its root barrel reaches `@usfm-tools/parser`, whose `grammar.ts` top-level loop Rollup keeps as a side effect even when unused), and all non-fallback controls code imports from it (vite aliases added in bible-edit + Ladle configs). **(3) parse-free file picker** — `scanUsfmBookCode` mirrors the lexer's rules (escapes, `\\+id`, `\\id*`, quoted attribute values, token-less empty `|`) and agrees with the parser across the BSB corpus and 20k randomized inputs; the one known divergence (an `\\id` after an unclosed top-level `\\fig`/`\\esb`, which the parser nests) is documented and pinned — only malformed files hit it, since USFM requires `\\id` first. `buildUsfmFilePickerGroups` now uses it, with a test that its groups match the parse-based book picker's. **Result:** main chunk 700 → 670 kB with zero parser/grammar/renderer code; everything parser-backed sits in a 31 kB `local-client` chunk the app never fetches (it's still emitted into `dist/`, i.e. embedded in the binary — fine as dead bytes). **UsfmBookPicker:** kept as a story/library component, moved to `/local`. Regression guard: `tests/entry-point-graph.test.ts` walks `deno info` for `src/index.ts` and fails if the static graph reaches `packages/usfm-parser/` (verified to fail when a fallback import is made static again). Tests: `default-client.test.ts`, `usfm-book-code-scan.test.ts`, file-picker parity; `deno task build`, frontend tsc + vite build, and Ladle build pass._

- [x] **Reduce Go parser allocations if the perf revisit needs it** — `BenchmarkParsePsalms` shows ~24 ms / ~80k allocs for Psalms on the dev machine, comparable to (not faster than) the TS parser's ~16 ms. The port inherits the TS design's allocation patterns: a token struct per lexeme, a node per text run, string concatenation when merging text tokens, and a fresh map per attributed node. Off-UI-thread parsing makes this tolerable, but if lower latency is wanted (e.g. for per-keystroke incremental reparses), profile and consider: preallocating the token slice, building merged text via `strings.Builder` or source slicing, pooling nodes, and lazy attribute maps. Tie into the "Verify performance end-to-end" item. _Done — re-measured first: on the current dev machine the baseline was ~16 ms / 19.3 MB / 79.8k allocs per Psalms parse, with GC marking taking roughly as much CPU as parsing. The profile put two-thirds of the bytes in the lexer, almost all in regrowing the token slice (~80-byte tokens, doubling from zero), and most of the rest in one heap node plus one heap `Position` per AST node and incrementally grown `Children` slices. String concatenation turned out to be negligible (the lexer already merges adjacent text, so `parseTextRun`'s merge loop almost never runs). Fixes: **(1)** `lexer.Tokenize` pre-sizes the token slice from `2·count(\) + count(\n)` (within ~1% of the actual count across the BSB corpus, +1/8 slack), and `advance` gained an ASCII fast path. **(2)** The parser allocates nodes and positions from 1024-entry slabs, and builds children on a shared scratch stack that `collect(base)` copies into exact-length, capacity-clipped slices carved from a pointer slab. The clipped capacity means an append to one node's `Children` copies instead of overwriting a neighbor's; parent `Children` stay non-nil. Strict-mode partial results are unchanged, because unfinished nodes were never attached before either. Attribute maps were left alone; they are rare in real text. **Result:** ~6.3 ms / 8.6 MB / 1.4k allocs (≈2.5× faster, 58× fewer allocations). What's left is essentially the token slice and the node slab. Shrinking `Token` (e.g. an int `TokenType`) would change the JSON/differential format for a small gain, so it was skipped. Verified with Go AST, token, classifier and preview dumps that are **byte-identical** before and after across all 66 BSB books (both preview modes). New `TestSlabAllocatedChildren` covers non-nil empty children, append isolation between siblings, and multi-chunk documents. The full Go suite and the bible-edit Go tests pass._
- [x] **Decide the fate of parser quirks inherited from the TS parser** — the Go parser port reproduces these faithfully (verified identical on the BSB corpus; also noted in the `parser` package comment): text after a chapter number is silently dropped (`\c 1 extra` loses "extra"); `\fig` in inline context (e.g. inside a paragraph) is reported as "Unknown marker" instead of being parsed as a figure; note-caller splitting collapses interior whitespace in the note's first text run and keeps a trailing space before the end marker (see `TestNoteTextKeepsTrailingSpace`). Decide per quirk whether it's correct USFM handling or a bug; fix in both parsers or document as intentional. _Done — all three were bugs; fixed identically in `parser.ts` and `parser/parser.go` (plus both preview view models). **Chapter text**: USFM gives `\c` only a number, but silently dropping content hides the user's text; the text after the number is now kept as chapter content (the preview shows it as a line) and reported as an error, `Unexpected text after chapter number '\c N'` (Go code `chapter-text`, at the `\c` position). **Inline `\fig`**: in USFM 3 `\fig ...\fig*` is character-level and normally sits inside a paragraph, so reporting it as unknown was wrong (and cascaded into unattached-attribute / stray-end-marker errors). `parseInlineContent` now dispatches it to `parseFigure`; the preview renders an inline figure as a styled `fig` span (`[Figure: alt]`, class `usfm-char usfm-fig`) rather than merged text, since text segments lose their boundary spaces. Because an inline `\fig` is now consumed up to `\fig*`, `parseFigure` also stops at a paragraph/`\c`/`\id` marker when unclosed, so a half-typed figure no longer swallows the rest of the book. Side effect: `scanUsfmBookCode`'s known divergence shrank to `\esb` only (test, doc comment, and README updated; `\fig` added to the randomized marker soup). **Note text**: the caller is the first word and the rest of the text run is now kept verbatim, like text after a verse number (the old `split(/\s+/)`+join collapsed interior whitespace; the trailing space was always correct, since it's source text before `\f*`). `TestNoteTextKeepsTrailingSpace` became `TestNoteTextKeepsWhitespace`. **Verification**: new Go and TS tests for each; the Go↔TS differential (AST + errors, and preview HTML in both modes) is byte-identical on the BSB corpus and on a 69-file stress corpus (BSB mutated with chapter text, loose note whitespace, closed/unclosed/attribute-only inline figures, top-level unclosed figures, and hand-written edge cases), which hit the new paths in 62 files / 507 figures with zero unknown-marker errors. The TS side of that differential was a scratchpad script and is still uncommitted._
- [x] **Investigate suspected typos carried over from the TS grammar** — the grammar port copied two oddities faithfully rather than fixing them silently: the cell list has `tch12` where the pattern suggests `thc12` should be, and `wl` has a default attribute (`lang`) but appears in no category (so it's `unknown`). Check against the USFM 3.x spec and fix both `grammar.ts` and `usfm-parser-go/grammar/grammar.go` (or document why they're intentional). _Done — checked against the official stylesheets (Paratext `usfm.sty` 3.0.11 and tcdocs `grammar/usfm3_1.sty` / `usx.rng`). **`tch12`**: a real typo, but upstream — `usfm3_1.sty` and `usx.rng` both define `tch12` (where our list came from), while 3.0's `usfm.sty` has `thc12`, which the `thc#` series and the spec docs use; replaced with `thc12` (so `\tch12` is now unknown). The same list also stopped `tcr#` at 9 (also inherited from `usfm3_1.sty`), though 3.0 defines `tcr10`–`tcr12`; added those. **`wl`**: not a typo — `\wl ...|lang\wl*` (non-vernacular words) is a character marker added in USFM 3.1.2 with `lang` as its default attribute; the grammar had the attribute but not the category, so it's now in `char`. Changed identically in `grammar.ts` and `grammar.go`; tests added, including a Go guard that every marker with a default attribute has a category._
- [x] **Parsing and AST documentation for usfm-parser-go** -- I am going to eventually remove the TS implementation of the usfm parser. Eventually the package usfm-parser will no longer exist, but I don't want to lose the documentation on parsing and AST for USFM. Create equivalanet documentation in `usfm-parser-go/README.md`. _Done — `usfm-parser-go/README.md` gained **USFM terminology** (marker forms, every category with examples, inline content, verses as milestones, default attributes), **Parsing USFM** (token types and lexer rules, per-construct parse and termination tables, whitespace conventions, the four error codes), **The AST** (every node type with its fields and children, plus a worked example), **Known limitations** and **Adding support for new markers**, and Go strict-mode/lexer/grammar usage examples. The content was written against the Go code and checked with `usfm parse`, not copied from the TS README, which is partly stale (it still says inline `\ref` is unsupported, and that milestones and figures use the grammar's default attribute). Writing it turned up the parser gaps listed in the next item._
- [ ] **Fix milestone and attribute-marker parsing gaps** — found while documenting; all inherited from the TS parser and listed under "Known limitations" in `usfm-parser-go/README.md`. The BSB corpus uses none of them. **(1)** The lexer doesn't recognize the milestone self-closer `\*`, so `\qt-s |who="X"\*` leaves a literal `\*` text node. **(2)** Milestone attributes only attach when `|` directly follows the marker. The usual form with a space (`\qt-s |who=…`) gives a `" "` text node plus `unattached-attribute`. **(3)** Unkeyed milestone and `\fig` attributes go under `default` instead of `who`/`sid`/`alt` from `grammar.DefaultAttribute`. **(4)** Outside a paragraph, `\vp 1a\vp*` becomes a one-line paragraph and reports `\vp*` as unexpected, and `\periph Title|id="x"` reports its attributes as unattached. **(5)** `NodeTable` is never produced, so rows are ungrouped siblings and the preview renders one table per row. The TS parser and the differential tools are gone (see "Remove usfm-parser"), so fixes only touch Go.
- [x] **Remove usfm-parser** -- Remove the TS-based `usfm-parser` from the code base. Replace its use in the ladle test hardness with some kind of stub. _Done: deleted `packages/usfm-parser` and `packages/usfm-parser-integration-tests` (and their workspace entries/vite aliases), plus everything in the TS packages that only existed because of the parser: usfm-model's preview view model/renderer, `buildUsfmBookPickerGroups`, the AST helpers `listChapterNumbersFromBook`/`listChapterMarkersInBook` and the `parse` re-export (the `/scan` subpath is merged back into the package root); usfm-controls' in-process TS language service (local client, `UsfmLanguageService`, diagnostics/classifier/completions, the lazy `default-client`), the `./local` entry point, `UsfmBookPicker`, the entry-point-graph guard and the unused `RequestMessage`/`ResponseMessage` types. Components now fall back to an inert `createStubLanguageClient()` (`language-service/stub-client.ts`): it keeps the version-gated document lifecycle, returns no diagnostics/tokens/completions, derives structure from the text scans, and previews the escaped source in a `<pre>`. Tests that assert on highlighting or diagnostics inject a regex-based fake (`tests/fake-language-client.ts`); parser-parity tests were rewritten with explicit expectations (preview-dom tests use engine-shaped HTML fixtures). The Go differential tools (`internal/{lex,ast,class,preview}dump`) and the "byte-identical to TS" rule are retired in AGENTS.md/READMEs/Go doc comments. Found and fixed along the way: the highlighter queued its classify request before the editor forwarded the triggering edit (plugin `update` runs before the update listener), so tokens could come back for the previous text; `scheduleRefresh` now defers one microtask._

## Key files

- `usfm-parser-go/` — the parser and engine (the TS parser it was ported from has been removed)
- `packages/usfm-controls/src/language-service/` — the `UsfmLanguageClient` protocol, document sync/sessions, and the inert stub client
- `apps/bible-edit/{main.go,app.go}` — Wails app where the engine gets bound

