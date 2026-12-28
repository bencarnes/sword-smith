# AGENTS.md

## Cursor Cloud specific instructions

This repository ("UsfmTools") contains tools for processing USFM (Unified Standard Format Markers) scripture text: TypeScript UI libraries, a Go parser/engine module, and a Wails desktop app.

### Project Layout

- `usfm-parser-go/` — **Go module** (`github.com/usfm-tools/usfm-parser-go`): USFM parser, diagnostics, preview renderer, LSP-like async engine, and the `usfm` CLI (`cmd/usfm`). See its README for architecture and protocol.
- `packages/usfm-controls/` — React + CodeMirror UI controls and the `UsfmLanguageClient` protocol
- `packages/usfm-model/` — parser-free helpers (book identifiers, file-picker grouping, chapter/book-code text scans)
- `apps/bible-edit/` — **BibleEdit** desktop editor (Wails): Go backend binding the engine + Vite/React frontend
- `bibles/bsb/usfm/` — Berean Standard Bible corpus (66 books) used by tests
- `work/` — backlog of work and history of changes, with more detail than the commit messages: `sword-smith-todo.md` is the current plan, `pre-swordsmith-todos.md` holds the entries from before the move to this repo. When you finish an item, tick it off and add a short _Done_ note on what was done and why; keep finished entries

The packages under `packages/` and the app's `frontend/` form one [Bun workspace](https://bun.com/docs/pm/workspaces): root `package.json`, one `bun.lock`, one `bunfig.toml`.

### Requirements

- **Bun 1.5+** ([install](https://bun.com/docs/installation)) — package manager, script runner and test runner; Node.js and npm are not needed
- **Go 1.22+** ([install](https://go.dev/dl/)) — needed by `bun run build` for `usfm-parser-go` and the app backend
- Desktop app builds additionally need the **Wails CLI v2** and (Linux) **WebKitGTK 4.0/4.1**

### Development Commands

| Task | Command | Where |
|------|---------|-------|
| Check + test everything | `bun run build` (runs `build.ts`; `./build.sh` wraps it). Not `bun build`, which is Bun's bundler | repo root |
| Install dependencies | `bun install` | repo root |
| Type-check TS (TypeScript 7) | `bun run check` | repo root |
| Test TS | `bun run test`, or `bun test <path>` for some files | repo root (`bunfig.toml` preloads the DOM, and is only read there) |
| Lint TS (Oxlint) | `bun run lint` | repo root |
| Vet/test Go | `go vet ./...` / `go test ./...` | `usfm-parser-go/` (also `apps/bible-edit/`) |
| Engine race suite | `go test -race ./engine/` | `usfm-parser-go/` |
| Build the CLI | `go build ./cmd/usfm` | `usfm-parser-go/` |
| Build the desktop app | `bun run build:bible-edit` (runs `apps/bible-edit/build.ts`; `apps/bible-edit/build.sh` wraps it) | repo root (auto-adds `-tags webkit2_41` when WebKitGTK 4.0 is absent) |
| Run the app in dev mode | `wails dev -tags webkit2_41` | `apps/bible-edit/` (tag required on distros without WebKitGTK 4.0, e.g. Debian 13+; plain `wails dev` fails with "webkit2gtk-4.0 not found") |
| Regenerate Wails JS bindings | `wails generate module` | `apps/bible-edit/` (after changing bound Go types/methods) |

`bun run check` covers both packages (sources and tests), the build scripts and the app frontend; `bun run test` covers **usfm-model** and **usfm-controls**. `bun run build` runs both, plus the frontend bundle and Go vet/tests for the parser and the app, in parallel. There is no TypeScript USFM parser: parsing and analysis live only in the Go module. Dependency order: **usfm-model** → **usfm-controls**; the Go module is independent; **bible-edit** depends on the Go module (via a `replace` directive in its `go.mod`) and on `usfm-controls` source (via vite aliases).

### Notes

- **npm install scripts are disabled** for security: `ignoreScripts = true` in `bunfig.toml`, plus an empty `trustedDependencies` in `package.json`, which switches off Bun's built-in list of trusted packages. Keep both. If a new dependency seems to need its install script, look for an alternative or ask first.
- Builds install with `--frozen-lockfile`; after changing a `package.json`, run `bun install` and commit `bun.lock`.
- Packages export TypeScript source via `package.json` `exports` (no `dist/` bundles).
- Local workspace imports use package names such as `@usfm-tools/controls`.
- TypeScript sources use `.js` extensions in relative imports; Bun, Vite and TypeScript resolve them to the `.ts` files.
- Language features (diagnostics, highlighting, completions, preview) flow through the `UsfmLanguageClient` protocol (`usfm-controls/src/language-service/protocol.ts`). In BibleEdit it is backed by the Go engine over Wails bindings (`apps/bible-edit/frontend/src/language-client.ts`); without an injected client, components fall back to an inert stub (`createStubLanguageClient`, `language-service/stub-client.ts`): it tracks documents but returns no diagnostics, tokens or completions, derives structure from the `@usfm-tools/model` text scans, and previews the escaped source. Tests that assert on highlighting or diagnostics inject the regex-based fake in `usfm-controls/tests/fake-language-client.ts`.
- Editor views showing the same file share one client document via `createDocumentSessionManager` (`usfm-controls/src/language-service/document-sessions.ts`), keyed by file id: edits forward to the client once and to sibling views synchronously (annotated CodeMirror transactions, excluded from the sibling's undo history); the `UsfmShell` owns the manager. Editors without a manager get a private document.
- The **bible-edit frontend** is bundled by Vite, run under Bun; `frontend/vite.config.ts` aliases `@usfm-tools/controls` to the package source, and `frontend/src/usfm-controls.d.ts` is a hand-maintained type shim for those imports — keep it in sync when the controls API changes. Generated bindings live in `frontend/wailsjs/` (do not edit by hand).
- **usfm-controls** React tests use happy-dom (`tests/dom-setup.ts`, `tests/testing-react.ts`, `tests/dom-test-hooks.ts`). CodeMirror-heavy suites pass `flushTimers: true` to `registerDomTestHooks()` so pending timers finish before unmount.
