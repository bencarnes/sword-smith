# SwordSmith

Desktop USFM editor built with [Wails](https://wails.io/). It hosts **`UsfmShell`** (`frontend/src/components/`) and bridges file I/O through Go so the webview cannot read or write arbitrary paths.

## Security model

All file access from the frontend goes through Go methods on `App` (`ReadFile`, `ReadFilePickerHeader`, `WriteFile`). A dedicated file service enforces an allowlist before any disk I/O:

| Kind | Rule | Example |
|------|------|---------|
| USFM | Extension `.usfm` or `.sfm` (case-insensitive), any directory | `/projects/bible/GEN.usfm` |
| Session | Exact basename `SwordSmith_Session.json`, any directory | `~/.config/SwordSmith/SwordSmith_Session.json` |

Everything else is rejected with `access denied`. USFM files must also be UTF-8: Go would replace any other bytes when sending the text to the UI, and saving would then damage the file. There is no path-prefix restriction — only the filename/extension rules above.

The session file stores the current USFM folder, recent folders, and UI settings (theme). By default it is written to `$XDG_CONFIG_HOME/SwordSmith/SwordSmith_Session.json` (or the platform equivalent).

The app used to be called BibleEdit. If there is no SwordSmith session file yet, the app copies `BibleEdit/BibleEdit_Session.json` from the same config folder on startup (`internal/session/migrate.go`) and leaves the original in place.

## Layout

```
app/
  main.go, app.go          # Wails entry + bound host methods (files, session, theme)
  usfm.go                  # UsfmService: binds the Go USFM engine (see below)
  internal/files/          # Allowlist + read/write service
  internal/session/        # Session JSON types, BibleEdit migration
  frontend/                # all the UI code (React + Vite); see its README
    src/app/               # startup and Wails wiring
      language-client.ts   # UsfmLanguageClient over the Wails bindings
    wailsjs/               # generated bindings (do not edit; `wails generate module`)
```

## USFM engine

Language features (diagnostics, syntax highlighting, completions, book/chapter
structure, preview HTML) are served by the Go engine from
[`usfm-parser-go`](../usfm-parser-go/README.md), a dependency wired through a
`replace` directive in `go.mod`. `UsfmService` (`usfm.go`) exposes the engine's
LSP-like lifecycle (`OpenDocument` / `ApplyChanges` / `CloseDocument`, versioned)
and feature pulls as bound methods; analyses run asynchronously and fresh
diagnostics are pushed to the frontend as the `usfm:analysis` Wails event. The
frontend adapter (`frontend/src/app/language-client.ts`) implements the
`UsfmLanguageClient` protocol from `frontend/src/language-service/` on top of those
bindings, so every parse runs in Go off the UI thread. After changing bound
methods or their types, regenerate the JS bindings with `wails generate module`.

## Drag-and-drop in the webview

Tab dragging in `UsfmShell` is implemented with **pointer events**, not the HTML5 DnD (Drag and Drop) API. On Linux, Wails renders in WebKitGTK, whose HTML5 DnD drop-target events (`dragenter`/`dragover`/`drop`) are unreliable: a drag visibly starts but no target ever accepts it, so the cursor stays "not allowed". The same code works in WebView2 (Windows) and WKWebView (macOS) but fails on Linux.

No Wails/Go option fixes this — `options.App.DragAndDrop{ EnableFileDrop }` only governs dropping OS files into the window, not dragging DOM elements between each other. Prefer pointer events (the approach the split resizers and tab dragging already use) for any future drag features.

## System theme detection in the webview

The `prefers-color-scheme` media query does **not** track the OS light/dark setting in the Linux WebKitGTK webview: it stays fixed regardless of the desktop theme. It works in WebView2 (Windows) and WKWebView (macOS).

On Linux, the app therefore asks Go for the theme at startup: `GetSystemTheme` (`app.go`) reads the GNOME `color-scheme` setting, then the `GTK_THEME` variable, and `frontend/src/app/system-theme.ts` passes the result to the UI. If neither gives an answer, the media query is used.

Following a theme change while the app is running is not supported on Linux. That is an accepted limitation: it isn't worth the extra complexity, since users can restart the app or pick a theme in the settings.

## Prerequisites

- Go 1.22+
- [Wails v2](https://wails.io/docs/gettingstarted/installation) CLI (`go install github.com/wailsapp/wails/v2/cmd/wails@latest`)
- Linux: `libgtk-3-dev`, `libwebkit2gtk-4.1-dev` (Ubuntu 24.04+), or the WebKitGTK 4.0 package on older systems
- [Bun 1.5+](https://bun.com/docs/installation) (for the frontend bundle)

## Development

From `app`:

```bash
wails dev   # also installs the frontend dependencies, with Bun
```

`wails dev` runs the Vite dev server and opens the desktop window with hot reload.

On systems that only have WebKitGTK 4.1 (Ubuntu 24.04+), the default `wails dev`
fails to compile with `Package 'webkit2gtk-4.0' ... not found`. Pass this tag
(`build.ts` adds it by itself):

```bash
wails dev -tags webkit2_41
```

The app runs in the native window `wails dev` opens — not in the browser. The
URLs printed in the terminal are for debugging: only the Wails dev server
(`http://localhost:34115`) injects the Go bindings, so the raw Vite URL renders a
blank page for this app.

## Build

From the repository root (works on Windows, macOS, and Linux; requires [Bun 1.5+](https://bun.com/docs/installation)):

```bash
bun app/build.ts
```

Or manually:

```bash
cd frontend && bun install --frozen-lockfile && bun run build && cd ..
wails build -s -tags webkit2_41   # omit -tags on systems with webkit2gtk-4.0
```

The binary is emitted as `build/bin/SwordSmith` (`SwordSmith.exe` on Windows, `SwordSmith.app` on macOS).

On Linux, add `--install` to also put the app in your applications menu, with its icon:

```bash
bun app/build.ts --install
```

The menu entry runs the app from the build folder, so run this again if you move the repository.

The icon is drawn in `appicon.svg`. After changing the drawing, export it again as `build/appicon.png` (1024x1024, used by the builds) and `windowicon.png` (128x128, used for the window on Linux).

## Go tests

```bash
cd app
go test ./...
```
