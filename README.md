# SwordSmith

An editing engine and a desktop editor for working with [USFM](https://ubsicap.github.io/usfm/) (Unified Standard Format Markers), a plain-text convention used for Bible translation files. The UI is TypeScript and React; parsing and language analysis run in Go.

## Architecture

Two top-level areas:

- **`app/`** — the **SwordSmith** desktop editor ([Wails](https://wails.io/)): a Go backend embedding the engine (see its [README](app/README.md)), and all the UI code in **`app/frontend/`** (see its [README](app/frontend/README.md))
- **`usfm-parser-go/`** — the **Go module**: USFM parser, LSP-like editing engine, and standalone CLI (see its [README](usfm-parser-go/README.md))

```mermaid
flowchart TB
  subgraph go["usfm-parser-go/ (Go module)"]
    engine["parser · engine · preview · cmd/usfm"]
  end
  subgraph app["app/ (Wails)"]
    backend["Go backend"]
    subgraph frontend["frontend/src/ (TypeScript)"]
      model["model/\n(book identifiers, pickers, chapter scans)"]
      controls["components/ + language-service/\n(React + CodeMirror UI, language-client protocol)"]
      startup["app/\n(startup, Wails wiring)"]
    end
  end
  model --> controls
  controls --> startup
  startup <--> backend
  engine --> backend
```

| Name | Role |
|--------|------|
| **usfm-parser-go** | The USFM parser and analysis engine: error-tolerant parsing, diagnostics, syntax classification, completions, book/chapter structure, and preview HTML rendering — as a Go library, an asynchronous LSP-like engine, and the `usfm` CLI (`check`, `parse`). The only USFM parser in the repository (it replaced the original TypeScript parser). |
| **app/frontend/src/components**, **language-service** | React controls: **`UsfmEditor`**, **`UsfmPreview`**, **`UsfmPane`**, **`UsfmWorkspace`**, **`UsfmShell`**, pickers — plus the **`UsfmLanguageClient`** protocol (LSP-like document sync + feature requests) they consume. In SwordSmith the client is backed by the Go engine; tests fall back to an inert stub client (no diagnostics or highlighting, escaped-source preview). |
| **app/frontend/src/model** | Parser-free helpers used by the UI layer: standard USFM **book identifier** metadata, file-picker grouping, and lightweight text scans (book code, picker header, chapter markers). |
| **app** | Desktop USFM editor. The Go side binds the engine (`UsfmService`) and enforces file-access rules; `frontend/src/app/` implements the language-client protocol over the Wails bindings, forwarding CodeMirror change sets as incremental updates and receiving pushed diagnostics. |

Supporting directories: **`bibles/`** holds the Berean Standard Bible USFM corpus used by tests; **`work/`** holds the backlog of work and the history of changes.

## Requirements

- **[Bun 1.5+](https://bun.com/docs/installation)** — installs, runs, tests and bundles the TypeScript code (Node.js and npm are not needed)
- **[Go 1.22+](https://go.dev/dl/)** — `usfm-parser-go` and the SwordSmith backend
- Building the desktop app additionally needs the **[Wails CLI](https://wails.io/docs/gettingstarted/installation)** v2 and, on Linux, **WebKitGTK** (4.0 or 4.1)

## Build and test everything

From the repository root (works on Windows, macOS, and Linux):

```bash
bun build.ts
```

This installs the locked dependencies, then in parallel: type-checks all the TypeScript, runs the UI tests, runs `go vet` and `go test` in `usfm-parser-go/`, and bundles the app frontend before running `go vet` and `go test` in `app/`.

npm install scripts are disabled (`app/frontend/bunfig.toml`), because they let any dependency run code on your machine.

TypeScript scripts directly:

```bash
cd app/frontend
bun install       # after cloning, or after changing package.json
bun run check     # type-check
bun run test      # run the UI tests
bun test tests/usfm-pane.test.tsx   # run some of them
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
bun app/build.ts   # bun install + vite build + wails build (from repo root)
```

GitHub Actions runs both build scripts on Windows, macOS and Linux for every push to `main` and every pull request (`.github/workflows/build.yml`). Each run offers the built apps for download, for 14 days.

## Releasing

Push a version tag:

```bash
git tag v1.2.0
git push origin v1.2.0
```

GitHub Actions then tests and builds the app from that tag, and drafts a release with the Windows, macOS and Linux apps and a list of the changes (`.github/workflows/release.yml`). Check the draft on the repository's Releases page, edit the notes if needed, and publish it. A tag with a suffix, such as `v1.2.0-beta`, becomes a pre-release.

The apps are not signed yet, so Windows and macOS warn people who download them. The Linux app needs WebKitGTK 4.1.

## Contributing

See [`Requirements.md`](Requirements.md) for what the app must do, [`AGENTS.md`](AGENTS.md) for tooling notes used in automated environments, [`UITerminology.md`](UITerminology.md) for the names of the parts of the UI, and [`usfm-parser-go/README.md`](usfm-parser-go/README.md) for the engine architecture and protocol.

## License

[MIT](LICENSE). The Bible text in `bibles/bsb/` is in the public domain; see its [attribution](bibles/bsb/ATTRIBUTION.md).
