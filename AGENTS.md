# AGENTS.md

## Cursor Cloud specific instructions

This repository ("sword-smith") contains tools for processing USFM (Unified Standard Format Markers) scripture text: a Go parser/engine module, and a Wails desktop app with a TypeScript UI.

### Project Layout

- `usfm-parser-go/` — **Go module** (`github.com/usfm-tools/usfm-parser-go`): USFM parser, diagnostics, preview renderer, LSP-like async engine, and the `usfm` CLI (`cmd/usfm`). See its README for architecture and protocol.
- `app/` — **SwordSmith** desktop editor (Wails): Go backend binding the engine
- `app/frontend/` — all the UI code, bundled by Vite:
  - `src/app/` — startup and Wails wiring
  - `src/components/`, `src/language-service/` — React + CodeMirror UI controls and the `UsfmLanguageClient` protocol. Keep these from importing `src/app/`, so the controls stay reusable
  - `src/model/` — parser-free helpers (book identifiers, file-picker grouping, chapter/book-code text scans)
  - `tests/` — all the UI tests
  - `wailsjs/` — generated Wails bindings (do not edit by hand)
- `Requirements.md` — numbered, high-level requirements for the app, in plain language
- `ReviewFileFormat.md` — the format of review files (`.usfmrev`), for authors of other tools. Keep it, `review-model.ts` and `usfmrev.schema.json` (both in `components/review/`) in step
- `UITerminology.md` — names for the parts of the UI, and where each lives in the code
- `bibles/bsb/usfm/` — Berean Standard Bible corpus (66 books) used by tests
- `work/` — backlog of work and history of changes, with more detail than the commit messages: `sword-smith-todo.md` is the current plan, `pre-swordsmith-todos.md` holds the entries from before the move to this repo. When you finish an item, tick it off and add a short _Done_ note on what was done and why; keep finished entries

`app/frontend/` holds the only `package.json`, `bun.lock`, `bunfig.toml` and `tsconfig.json`, so run Bun installs and package scripts there. The two build scripts run from anywhere.

### Requirements

- **Bun 1.5+** ([install](https://bun.com/docs/installation)) — package manager, script runner and test runner; Node.js and npm are not needed
- **Go 1.22+** ([install](https://go.dev/dl/)) — needed by `build.ts` for `usfm-parser-go` and the app backend
- Desktop app builds additionally need the **Wails CLI v2** and (Linux) **WebKitGTK 4.0/4.1**

### Development Commands

| Task | Command | Where |
|------|---------|-------|
| Check + test everything | `bun build.ts` | repo root |
| Install dependencies | `bun install` | `app/frontend/` |
| Type-check TS (TypeScript 7) | `bun run check` | `app/frontend/` |
| Test TS | `bun run test`, or `bun test <path>` for some files | `app/frontend/` (`bunfig.toml` preloads the DOM, and is only read there) |
| Lint TS (Oxlint) | `bun run lint` | `app/frontend/` (lints the build scripts too) |
| Vet/test Go | `go vet ./...` / `go test ./...` | `usfm-parser-go/` (also `app/`) |
| Engine race suite | `go test -race ./engine/` | `usfm-parser-go/` |
| Build the CLI | `go build ./cmd/usfm` | `usfm-parser-go/` |
| Build the desktop app | `bun app/build.ts` | repo root (auto-adds `-tags webkit2_41` when WebKitGTK 4.0 is absent) |
| Run the app in dev mode | `wails dev -tags webkit2_41` | `app/` (tag required on distros without WebKitGTK 4.0, e.g. Debian 13+; plain `wails dev` fails with "webkit2gtk-4.0 not found") |
| Regenerate Wails JS bindings | `wails generate module` | `app/` (after changing bound Go types/methods) |

`bun run check` covers the UI sources and tests and both build scripts. `bun build.ts` runs the type check and UI tests, plus the frontend bundle and Go vet/tests for the parser and the app, in parallel. There is no TypeScript USFM parser: parsing and analysis live only in the Go module. The Go module is independent; the app depends on it via a `replace` directive in `app/go.mod`.

### Notes

- **npm install scripts are disabled** for security: `ignoreScripts = true` in `bunfig.toml`, plus an empty `trustedDependencies` in `package.json`, which switches off Bun's built-in list of trusted packages. Keep both. If a new dependency seems to need its install script, look for an alternative or ask first.
- Builds install with `--frozen-lockfile`; after changing `package.json`, run `bun install` and commit `bun.lock`.
- TypeScript sources use `.js` extensions in relative imports; Bun, Vite and TypeScript resolve them to the `.ts` files.
- Language features (diagnostics, highlighting, completions, preview) flow through the `UsfmLanguageClient` protocol (`app/frontend/src/language-service/protocol.ts`). In SwordSmith it is backed by the Go engine over Wails bindings (`app/frontend/src/app/language-client.ts`); without an injected client, components fall back to an inert stub (`createStubLanguageClient`, `language-service/stub-client.ts`): it tracks documents but returns no diagnostics, tokens or completions, derives structure from the `src/model` text scans, and previews the escaped source. Tests that assert on highlighting or diagnostics inject the regex-based fake in `app/frontend/tests/fake-language-client.ts`.
- Editor views showing the same file share one client document via `createDocumentSessionManager` (`app/frontend/src/language-service/document-sessions.ts`), keyed by file id: edits forward to the client once and to sibling views synchronously (annotated CodeMirror transactions, excluded from the sibling's undo history); the `UsfmShell` owns the manager. Editors without a manager get a private document.
- React tests use happy-dom (`tests/dom-setup.ts`, `tests/testing-react.ts`, `tests/dom-test-hooks.ts`). Suites that render components call `registerDomTestHooks()` to unmount them after each test. Components must clear their own timers on unmount; the tests do not wait for them.
