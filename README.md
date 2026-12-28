# UsfmTools

Libraries, an editing engine, and a desktop editor for working with [USFM](https://ubsicap.github.io/usfm/) (Unified Standard Format Markers), a plain-text convention used for Bible translation files. The UI layer is TypeScript (Bun workspace); parsing and language analysis run in Go.

## Architecture

Three top-level areas:

- **`packages/`** — the TypeScript libraries, part of a **Bun workspace** with the app frontend (root `package.json`)
- **`usfm-parser-go/`** — the **Go module**: USFM parser, LSP-like editing engine, and standalone CLI (see its [README](usfm-parser-go/README.md))
- **`apps/bible-edit/`** — the **BibleEdit** desktop editor ([Wails](https://wails.io/)): a Go backend embedding the engine, hosting the React `UsfmShell` frontend (see its [README](apps/bible-edit/README.md))

```mermaid
flowchart TB
  subgraph packages["packages/ (TypeScript, Bun workspace)"]
    model["usfm-model\n(book identifiers, pickers, chapter scans)"]
    controls["usfm-controls\n(React + CodeMirror UI, language-client protocol)"]
  end
  subgraph go["usfm-parser-go/ (Go module)"]
    engine["parser · engine · preview · cmd/usfm"]
  end
  subgraph app["apps/bible-edit/ (Wails)"]
    bibleedit["Go backend + React frontend"]
  end
  model --> controls
  controls --> bibleedit
  engine --> bibleedit
```

| Name | Role |
|--------|------|
| **usfm-parser-go** | The USFM parser and analysis engine: error-tolerant parsing, diagnostics, syntax classification, completions, book/chapter structure, and preview HTML rendering — as a Go library, an asynchronous LSP-like engine, and the `usfm` CLI (`check`, `parse`). The only USFM parser in the repository (it replaced the original TypeScript parser). |
| **usfm-controls** | React controls: **`UsfmEditor`**, **`UsfmPreview`**, **`UsfmPane`**, **`UsfmWorkspace`**, **`UsfmShell`**, pickers — plus the **`UsfmLanguageClient`** protocol (LSP-like document sync + feature requests) they consume. In BibleEdit the client is backed by the Go engine; standalone use and tests fall back to an inert stub client (no diagnostics or highlighting, escaped-source preview). |
| **usfm-model** | Parser-free helpers used by the UI layer: standard USFM **book identifier** metadata, file-picker grouping, and lightweight text scans (book code, picker header, chapter markers). |
| **apps/bible-edit** | Desktop USFM editor. The Go side binds the engine (`UsfmService`) and enforces file-access rules; the frontend implements the language-client protocol over the Wails bindings, forwarding CodeMirror change sets as incremental updates and receiving pushed diagnostics. |

Supporting directories: **`bibles/`** holds the Berean Standard Bible USFM corpus used by tests; **`work/`** holds the backlog of work and the history of changes.

## Requirements

- **[Bun 1.5+](https://bun.com/docs/installation)** — installs, runs, tests and bundles the TypeScript code (Node.js and npm are not needed)
- **[Go 1.22+](https://go.dev/dl/)** — `usfm-parser-go` and the BibleEdit backend
- Building the desktop app additionally needs the **[Wails CLI](https://wails.io/docs/gettingstarted/installation)** v2 and, on Linux, **WebKitGTK** (4.0 or 4.1)

## Build and test everything

From the repository root (works on Windows, macOS, and Linux):

```bash
bun run build
```

The build logic lives in `build.ts`; `./build.sh` is a thin wrapper around `bun run build` for POSIX shells.

This installs the locked dependencies, then in parallel: type-checks all the TypeScript, runs the UI tests, runs `go vet` and `go test` in `usfm-parser-go/`, and bundles the app frontend before running `go vet` and `go test` in `apps/bible-edit/`.

npm install scripts are disabled (`bunfig.toml`), because they let any dependency run code on your machine.

TypeScript scripts directly:

```bash
bun install       # after cloning, or after changing a package.json
bun run check     # type-check the packages and the app frontend
bun run test      # run the UI tests
bun test packages/usfm-model   # run some of them
bun run lint      # lint
```

Go module directly:

```bash
cd usfm-parser-go
go vet ./... && go test ./...
go test -race ./engine/    # engine concurrency suite
go build ./cmd/usfm        # the standalone CLI
```

Desktop app:

```bash
bun run build:bible-edit # bun install + vite build + wails build (from repo root)
```

## Contributing

See **`AGENTS.md`** for tooling notes used in automated environments, and **`usfm-parser-go/README.md`** for the engine architecture and protocol.
