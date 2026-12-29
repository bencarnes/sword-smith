# SwordSmith frontend

All the UI code for the SwordSmith desktop app: React controls for editing USFM scripture text, built on [CodeMirror 6](https://codemirror.net/), plus the startup code that connects them to the Go backend. For what the parts of the window are called, see [UITerminology.md](../../UITerminology.md).

## Layout

| Folder | Contents |
|--------|----------|
| `src/app/` | Startup and Wails wiring: the file-system host, the Go-backed language client and system theme detection |
| `src/components/` | The React controls. `UsfmShell` is the whole window; it contains `UsfmWorkspace` (tabs in a grid of up to 2×2), which contains a `UsfmPane` per file, which contains `UsfmEditor` and `UsfmPreview` |
| `src/language-service/` | `UsfmLanguageClient`, the protocol the controls use to reach a USFM engine, and the code that keeps documents in sync with it |
| `src/model/` | Small helpers that don't need a parser (see [below](#model-helpers)) |
| `src/styles.css` | Theme colors, and the styling of the preview's `usfm-*` classes |
| `tests/` | All the UI tests |
| `wailsjs/` | Generated Wails bindings; do not edit by hand |

`components/`, `language-service/` and `model/` must not import from `src/app/`. They reach the outside world only through two interfaces, so tests can replace both:

- **`UsfmShellHost`** (`components/usfm-shell/host.ts`) lists folders, reads and writes files, and loads and saves settings. The app's version is `src/app/host.ts`; tests use the in-memory one in `tests/fixture-host.ts`.
- **`UsfmLanguageClient`** (`language-service/protocol.ts`) provides diagnostics, highlighting, completions, chapter structure and preview HTML. The app's version is `src/app/language-client.ts`.

Props are documented in the source, next to each component.

## How it works

```
┌──────────────────────────────────────────────────────────────┐
│  UsfmShell › UsfmWorkspace › UsfmPane › UsfmEditor (React)   │
│  CodeMirror 6 holds the live document                        │
└──────────────────────────────┬───────────────────────────────┘
                               │ UsfmLanguageClient: incremental edits out;
                               │ diagnostics pushed back; highlighting,
                               │ completions, structure, preview on request
                               ▼
┌──────────────────────────────────────────────────────────────┐
│  Go engine (usfm-parser-go) through the Wails bindings       │
└──────────────────────────────────────────────────────────────┘
```

**The live document stays in CodeMirror.** Copying a whole book into React state on every keystroke is too slow for large books such as Psalms, so the slower work waits for a pause in typing:

| Work | Wait after typing |
|------|-------------------|
| Copy the text into the workspace state | 500 ms |
| Refresh the preview in split view | 1.5 s |
| Resume scroll sync | 500 ms |

Saving flushes the pending text first. The preview replaces only the chapters whose HTML changed.

**One document per file.** Editors showing the same file share one engine document through `createDocumentSessionManager`, so edits in one tab appear at once in the others.

**Diagnostics are pushed.** The engine analyzes after each edit and sends the result, which feeds both the errors panel and the squiggles in the editor. Nothing in the UI polls or parses.

**Without a language client**, components use an inert stub (`stub-client.ts`): no diagnostics, highlighting or completions, and a preview that shows the escaped source. It exists for tests and does not analyze USFM.

**Settings skip the shell.** `SettingsPane` reads and writes them through `useSettings()`, and `SettingsProvider` saves them through the host. Use this pattern for state that nothing else in the shell reads. Keep state that is shared across the shell, such as open tabs, focus and unsaved flags, in `UsfmShell`.

**Themes** use Tailwind's `dark:` variants and the CSS variables in `src/styles.css`. `SettingsProvider` applies the chosen theme (light, dark or system) to everything inside it.

## Model helpers

`src/model/` holds quick text scans for when a round trip to the engine isn't worth it:

- **Book identifiers**: the [standard USFM book codes](https://ubsicap.github.io/usfm/identification/books.html), in the official order.
- **`buildUsfmFilePickerGroups`** sorts a folder's files into Old Testament, New Testament, other standard books and non-standard files, by the `\id` code in each file. It reads the code with `scanUsfmBookCode`, which follows the Go lexer's rules. The two only disagree when an unclosed `\esb` comes before the `\id`.
- **`scanUsfmPickerHeaderFromText`** keeps only the text before the first `\c`, which is all the file list needs.
- **`listChapterMarkersInUsfm`** lists the first book's `\c` markers with their UTF-16 offsets. Chapter numbers are kept exactly as written: not sorted, converted or deduplicated.

## Commands

Run these from `app/frontend/`:

| Command | Description |
|---------|-------------|
| `bun install` | Install dependencies, after cloning or changing `package.json` |
| `bun run check` | Type-check sources, tests and build scripts |
| `bun run test` | Run all the tests |
| `bun test tests/usfm-pane.test.tsx` | Run some of them |
| `bun run lint` | Lint sources, tests and build scripts |

To run the app, see the [app README](../README.md).

Component tests import `./testing-react.ts`, which registers a simulated DOM (happy-dom) before Testing Library loads, and call `registerDomTestHooks()` to unmount components after each test. To test highlighting or diagnostics, use the client in `tests/fake-language-client.ts`.

## License

MIT
