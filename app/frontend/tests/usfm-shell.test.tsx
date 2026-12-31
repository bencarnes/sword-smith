import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor } from "./testing-react.ts";
import { createRef } from "react";
import { UsfmShell, type UsfmShellHandle } from "../src/components/usfm-shell/UsfmShell.js";
import { parentFolderName } from "../src/components/usfm-workspace/standalone-folders.js";
import { createFixtureUsfmShellHost } from "./fixture-host.ts";
import type { UsfmShellHost } from "../src/components/usfm-shell/host.js";
import type { ApplicationSettings } from "../src/components/settings-pane/settings-model.js";
import {
  applyLineEnding,
  detectLineEnding,
  lineColumnToSourceOffset,
  normalizeLineEndings,
  sourceOffsetToLineColumn,
} from "../src/components/usfm-shell/line-offsets.js";
import { EditorView } from "@codemirror/view";
import { createFakeLanguageClient } from "./fake-language-client.ts";


/**
 * jsdom has no layout engine, so `document.elementFromPoint` always returns null. The file
 * drag-drop gesture resolves its target group through that API, so stub it to report a chosen
 * element. Returns a restore function.
 */
function stubElementFromPoint(el: Element): () => void {
  const original = document.elementFromPoint;
  document.elementFromPoint = () => el;
  return () => {
    document.elementFromPoint = original;
  };
}

function makeHost(
  files: readonly { id: string; name: string; usfm: string }[],
  settingsStore?: { value: ApplicationSettings | null },
  writeLog?: { id: string; content: string }[],
): UsfmShellHost {
  const store = settingsStore ?? { value: null };
  const folderPath = "/test/folder";
  const host: UsfmShellHost = {
    label: "Test folder",
    folderPath,
    async listRecentFolders() {
      return [{ path: folderPath, label: "Test folder" }];
    },
    async openFolder() {},
    async pickFolder() {},
    async pickFile() {
      return null;
    },
    async listFiles() {
      return files.map((f) => ({ id: f.id, name: f.name }));
    },
    async readFile(id: string) {
      const f = files.find((x) => x.id === id);
      return f ? f.usfm : null;
    },
    async listFolderCompanions() {
      return { folderPath: host.folderPath, files: [] };
    },
    async readCompanion(_kind, path) {
      throw new Error(`no such file: ${path}`);
    },
    async pickCompanion() {
      return null;
    },
    async saveCompanion() {},
    async saveCompanionAs() {
      return null;
    },
    async exportReviewSchema() {},
    async loadSettings() {
      return store.value;
    },
    async saveSettings(next) {
      store.value = next;
    },
  };
  if (writeLog) {
    host.writeFile = async (id, content) => {
      writeLog.push({ id, content });
    };
  }
  return host;
}

describe("UsfmShell — line-offset helpers", () => {
  it("round-trips offsets through line/column", () => {
    const text = "line 0\nline one\nline two";
    expect(lineColumnToSourceOffset(text, 0, 0)).toBe(0);
    expect(lineColumnToSourceOffset(text, 1, 0)).toBe(7);
    expect(lineColumnToSourceOffset(text, 1, 4)).toBe(11);
    expect(sourceOffsetToLineColumn(text, 11)).toEqual({ line: 1, column: 4 });
  });

  it("clamps out-of-range positions", () => {
    const text = "a\nb";
    expect(lineColumnToSourceOffset(text, 99, 99)).toBe(text.length);
    expect(lineColumnToSourceOffset(text, 0, 99)).toBe(1); // clamped to line length
  });

  it("normalizes CRLF and lone CR line breaks to LF", () => {
    expect(normalizeLineEndings("a\r\nb\rc\nd")).toBe("a\nb\nc\nd");
    expect(normalizeLineEndings("plain\ntext")).toBe("plain\ntext");
  });

  it("detects the most common line ending", () => {
    expect(detectLineEnding("a\nb\n")).toBe("\n");
    expect(detectLineEnding("a\r\nb\r\n")).toBe("\r\n");
    expect(detectLineEnding("a\rb\r")).toBe("\r");
    expect(detectLineEnding("a\r\nb\r\nc\n")).toBe("\r\n");
    expect(detectLineEnding("a\r\nb\n")).toBe("\n");
    expect(detectLineEnding("no line breaks")).toBe("\n");
  });

  it("restores the original text after normalizing it", () => {
    for (const text of ["a\n\nb\n", "a\r\n\r\nb\r\n", "a\r\rb"]) {
      expect(applyLineEnding(normalizeLineEndings(text), detectLineEnding(text))).toBe(text);
    }
  });
});

describe("UsfmShell", () => {
  it("lists files from the host in the file browser tab (default)", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" },
      { id: "f://b", name: "B.usfm", usfm: "\\id EXO\n\\c 1\n\\p\n\\v 1 hi" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));
    expect(screen.getByTestId("usfm-shell-file-B.usfm")).toBeTruthy();
    // The file-browser tab is selected by default.
    const filesTab = screen.getByTestId("usfm-shell-sidebar-tab-files");
    expect(filesTab.getAttribute("aria-selected")).toBe("true");
    // Folder name is shown in the bottom selector, not as a top heading.
    expect(screen.getByTestId("usfm-shell-folder-selector-label").textContent).toBe("Test folder");
    expect(screen.queryByText("Test folder", { selector: ".uppercase" })).toBeNull();
  });

  it("shows the folder path as a tooltip and exposes recent/open controls", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-folder-selector"));
    const label = screen.getByTestId("usfm-shell-folder-selector-label");
    expect(label.getAttribute("title")).toBe("/test/folder");
    expect(screen.getByTestId("usfm-shell-folder-selector-recent").getAttribute("title")).toBe(
      "open recent folder",
    );
    expect(screen.getByTestId("usfm-shell-folder-selector-open").getAttribute("title")).toBe(
      "Open new folder",
    );
  });

  it("switches folders from the recent dropdown and open-new-folder button", async () => {
    const host = createFixtureUsfmShellHost();
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-GEN.usfm"));
    expect(screen.getByTestId("usfm-shell-folder-selector-label").textContent).toBe(
      "Sample bible folder",
    );

    fireEvent.click(screen.getByTestId("usfm-shell-folder-selector-open"));
    await waitFor(() =>
      expect(screen.getByTestId("usfm-shell-folder-selector-label").textContent).toBe(
        "Compact bible folder",
      ),
    );
    expect(screen.getByTestId("usfm-shell-folder-selector-label").getAttribute("title")).toBe(
      "/fake/bible/compact",
    );

    fireEvent.click(screen.getByTestId("usfm-shell-folder-selector-recent"));
    const recentOption = await screen.findByRole("option", { name: /Sample bible folder/i });
    fireEvent.click(recentOption);
    await waitFor(() =>
      expect(screen.getByTestId("usfm-shell-folder-selector-label").textContent).toBe(
        "Sample bible folder",
      ),
    );
    await waitFor(() => screen.getByTestId("usfm-shell-file-PSA.usfm"));
  });

  it("opens a file as a workspace tab on click", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));
    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /A\.usfm/i }));
  });

  it("focuses the existing tab when the same file is clicked again", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));
    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /A\.usfm/i }));
    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    const tabs = screen.getAllByRole("tab", { name: /A\.usfm/i });
    expect(tabs.length).toBe(1);
  });

  it("opens the same file in a second tab group while keeping one copy per group", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));

    // Open A in the only group, then split into 1×2 so slot 1 is empty.
    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /A\.usfm/i }));
    fireEvent.click(screen.getByRole("button", { name: /tab group layout 1×1/i }));
    fireEvent.click(screen.getByRole("option", { name: /1×2 layout/i }));
    const emptySlot = await screen.findByLabelText(/empty tab group/i);

    // Activate the empty group and open A again — it opens a second tab there (one per group).
    fireEvent.pointerDown(emptySlot, { button: 0 });
    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    await waitFor(() => expect(screen.getAllByRole("tab", { name: /A\.usfm/i }).length).toBe(2));

    // Clicking A again while the second group is active focuses the existing copy — no third tab.
    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    expect(screen.getAllByRole("tab", { name: /A\.usfm/i }).length).toBe(2);
  });

  it("toggles the sidebar between expanded and collapsed", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN" },
    ]);
    render(<UsfmShell host={host} />);
    expect(screen.getByTestId("usfm-shell-sidebar-panel")).toBeTruthy();
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-toggle"));
    expect(screen.queryByTestId("usfm-shell-sidebar-panel")).toBeNull();
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-toggle"));
    expect(screen.getByTestId("usfm-shell-sidebar-panel")).toBeTruthy();
  });

  it("switches sidebar tab from files to search via vertical tabs", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-tab-search"));
    expect(screen.getByTestId("usfm-shell-file-search")).toBeTruthy();
    expect(screen.queryByTestId("usfm-shell-file-browser")).toBeNull();
  });

  it("shows search results across files and selecting one opens that file", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 alpha bravo" },
      { id: "f://b", name: "B.usfm", usfm: "\\id EXO\n\\c 1\n\\p\n\\v 1 charlie bravo delta" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-tab-search"));
    const input = screen.getByLabelText(/search query/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "bravo" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => screen.getByTestId("usfm-shell-search-result-0"));
    fireEvent.click(screen.getByTestId("usfm-shell-search-result-0"));
    await waitFor(() => screen.getByRole("tab", { name: /A\.usfm/i }));
  });

  it("selects the exact match in a CRLF file (editor holds LF text)", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\r\n\\c 1\r\n\\p\r\n\\v 1 alpha\r\n\\v 2 bravo" },
    ]);
    const { container } = render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-tab-search"));
    const input = screen.getByLabelText(/search query/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "bravo" } });
    fireEvent.submit(input.closest("form")!);
    await waitFor(() => screen.getByTestId("usfm-shell-search-result-0"));
    fireEvent.click(screen.getByTestId("usfm-shell-search-result-0"));
    await waitFor(() => {
      const dom = container.querySelector(".cm-editor") as HTMLElement | null;
      const view = dom ? EditorView.findFromDOM(dom) : null;
      if (!view) throw new Error("editor not mounted");
      // happy-dom collapses the selection when the editor takes focus, so
      // check where it starts; raw CRLF offsets would land 4 chars late.
      const doc = view.state.doc.toString();
      expect(view.state.selection.main.from).toBe(doc.indexOf("bravo"));
    });
  });

  it("renders the errors tab with bug icon and validation count", async () => {
    const host = makeHost([
      // \xyz is an unknown marker — the fake client reports it.
      { id: "f://bad", name: "Bad.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 ok\n\\xyz unknown\n" },
    ]);
    render(<UsfmShell host={host} languageClient={createFakeLanguageClient()} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-Bad.usfm"));
    fireEvent.click(screen.getByTestId("usfm-shell-file-Bad.usfm"));
    const count = await screen.findByTestId("usfm-shell-errors-count", undefined, { timeout: 2500 });
    expect(Number(count.textContent)).toBeGreaterThan(0);
  });

  it("opens files into the active tab group and follows it in the errors panel", async () => {
    const host = makeHost([
      // \xyz is an unknown marker, so Bad.usfm produces a diagnostic; Good.usfm is clean.
      { id: "f://bad", name: "Bad.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 ok\n\\xyz unknown\n" },
      { id: "f://good", name: "Good.usfm", usfm: "\\id EXO\n\\c 1\n\\p\n\\v 1 fine" },
    ]);
    render(<UsfmShell host={host} languageClient={createFakeLanguageClient()} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-Bad.usfm"));

    // Open Bad in the only (active) group; its error surfaces in the errors panel.
    fireEvent.click(screen.getByTestId("usfm-shell-file-Bad.usfm"));
    await screen.findByTestId("usfm-shell-errors-count", undefined, { timeout: 2500 });

    // Split into 1×2; Bad stays in slot 0, leaving slot 1 empty.
    fireEvent.click(screen.getByRole("button", { name: /tab group layout 1×1/i }));
    fireEvent.click(screen.getByRole("option", { name: /1×2 layout/i }));
    const emptySlot = await screen.findByLabelText(/empty tab group/i);

    // Pressing inside the empty group makes it active, so the next opened file lands there.
    fireEvent.pointerDown(emptySlot, { button: 0 });
    fireEvent.click(screen.getByTestId("usfm-shell-file-Good.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /Good\.usfm/i }));
    // Both groups are populated now — Bad did not move out of slot 0.
    expect(screen.getByRole("tab", { name: /Bad\.usfm/i })).toBeTruthy();
    // Good (clean) is the active tab page, so the errors panel clears its count.
    await waitFor(() => expect(screen.queryByTestId("usfm-shell-errors-count")).toBeNull());

    // Pressing inside Bad's pane re-activates slot 0; the errors panel follows it back.
    const badPane = document.querySelectorAll(".cm-content")[0]!;
    fireEvent.pointerDown(badPane, { button: 0 });
    await screen.findByTestId("usfm-shell-errors-count", undefined, { timeout: 2500 });
  });

  it("opens a file dragged from the sidebar into a tab group", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" },
      { id: "f://b", name: "B.usfm", usfm: "\\id EXO\n\\c 1\n\\p\n\\v 1 hi" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));

    // Open A so the group has a tab (which surfaces the layout selector), then split into 1×2 so
    // slot 1 is empty.
    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /A\.usfm/i }));
    fireEvent.click(screen.getByRole("button", { name: /tab group layout 1×1/i }));
    fireEvent.click(screen.getByRole("option", { name: /1×2 layout/i }));
    const emptySlot = await screen.findByLabelText(/empty tab group/i);

    // Pointer-drag B out of the sidebar and drop it onto the empty slot. jsdom has no layout, so
    // stub elementFromPoint to report the empty slot under the pointer.
    const restore = stubElementFromPoint(emptySlot);
    try {
      const row = screen.getByTestId("usfm-shell-file-B.usfm");
      fireEvent.pointerDown(row, { button: 0, clientX: 0, clientY: 0 });
      fireEvent.pointerMove(row, { clientX: 200, clientY: 40 }); // past the drag threshold
      fireEvent.pointerUp(row, { clientX: 200, clientY: 40 });
    } finally {
      restore();
    }

    // B opened into the previously empty slot, so no empty drop target remains.
    await waitFor(() => screen.getByRole("tab", { name: /B\.usfm/i }));
    expect(screen.queryByLabelText(/empty tab group/i)).toBeNull();
    expect(screen.getByRole("tab", { name: /A\.usfm/i })).toBeTruthy();
  });

  it("closes every tab in a group from the tab context menu", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" },
      { id: "f://b", name: "B.usfm", usfm: "\\id EXO\n\\c 1\n\\p\n\\v 1 hi" },
    ]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));

    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /A\.usfm/i }));
    fireEvent.click(screen.getByTestId("usfm-shell-file-B.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /B\.usfm/i }));

    fireEvent.contextMenu(screen.getByRole("tab", { name: /A\.usfm/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Close All" }));

    await waitFor(() => expect(screen.queryByRole("tab", { name: /A\.usfm/i })).toBeNull());
    expect(screen.queryByRole("tab", { name: /B\.usfm/i })).toBeNull();
  });

  it("toggles the bottom bar between expanded and collapsed", () => {
    const host = makeHost([]);
    render(<UsfmShell host={host} />);
    expect(screen.getByTestId("usfm-shell-bottom-panel")).toBeTruthy();
    fireEvent.click(screen.getByTestId("usfm-shell-bottom-toggle"));
    expect(screen.queryByTestId("usfm-shell-bottom-panel")).toBeNull();
    fireEvent.click(screen.getByTestId("usfm-shell-bottom-toggle"));
    expect(screen.getByTestId("usfm-shell-bottom-panel")).toBeTruthy();
  });

  it("opens the settings pane as a workspace tab when the gear is clicked", async () => {
    const host = makeHost([]);
    render(<UsfmShell host={host} />);
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-settings"));
    await waitFor(() => screen.getByTestId("settings-pane"));
    expect(screen.getByRole("tab", { name: /Settings/i })).toBeTruthy();
  });

  it("reuses the single settings tab when the gear is clicked again", async () => {
    const host = makeHost([]);
    render(<UsfmShell host={host} />);
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-settings"));
    await waitFor(() => screen.getByTestId("settings-pane"));
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-settings"));
    expect(screen.getAllByRole("tab", { name: /Settings/i }).length).toBe(1);
  });

  it("loads the persisted theme and saves a change through the host", async () => {
    const store: { value: ApplicationSettings | null } = { value: { theme: "dark" } };
    const host = makeHost([], store);
    render(<UsfmShell host={host} />);
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-settings"));
    await waitFor(() => screen.getByTestId("settings-pane"));

    // Persisted "dark" is reflected as the checked option and applied to the shell.
    const dark = screen.getByTestId("settings-theme-option-dark").querySelector("input")!;
    await waitFor(() => expect((dark as HTMLInputElement).checked).toBe(true));
    await waitFor(() =>
      expect(screen.getByTestId("theme-scope").getAttribute("data-theme")).toBe("dark"),
    );

    // Selecting "light" persists through the host and updates the resolved theme.
    const light = screen.getByTestId("settings-theme-option-light").querySelector("input")!;
    fireEvent.click(light);
    await waitFor(() => expect(store.value).toEqual({ theme: "light" }));
    await waitFor(() =>
      expect(screen.getByTestId("theme-scope").getAttribute("data-theme")).toBe("light"),
    );
  });

  it("toggles the resolved theme when light and dark are selected in settings", async () => {
    const host = makeHost([]);
    render(<UsfmShell host={host} />);
    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-settings"));
    await waitFor(() => screen.getByTestId("settings-pane"));

    fireEvent.click(screen.getByTestId("settings-theme-option-light").querySelector("input")!);
    await waitFor(() =>
      expect(screen.getByTestId("theme-scope").getAttribute("data-theme")).toBe("light"),
    );
    expect(screen.getByTestId("theme-scope").classList.contains("dark")).toBe(false);

    fireEvent.click(screen.getByTestId("settings-theme-option-dark").querySelector("input")!);
    await waitFor(() =>
      expect(screen.getByTestId("theme-scope").getAttribute("data-theme")).toBe("dark"),
    );
    expect(screen.getByTestId("theme-scope").classList.contains("dark")).toBe(true);
  });

  it("defaults to the system theme preference when no settings are persisted", async () => {
    const host = makeHost([]);
    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("theme-scope"));
    const resolved = screen.getByTestId("theme-scope").getAttribute("data-theme");
    expect(resolved === "light" || resolved === "dark").toBe(true);
  });

  it("reopens file content from the host instead of a stale sidebar cache", async () => {
    const disk = new Map<string, string>([["f://a", "\\id GEN\n\\c 1\n\\p\n\\v 1 original"]]);
    const host = makeHost([]);
    host.listFiles = async () => [{ id: "f://a", name: "A.usfm" }];
    host.readFile = async (id) => disk.get(id) ?? null;
    host.writeFile = async (id, content) => {
      disk.set(id, content);
    };

    render(<UsfmShell host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));
    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /A\.usfm/i }));

    disk.set("f://a", "\\id GEN\n\\c 1\n\\p\n\\v 1 saved on disk");
    fireEvent.click(screen.getByRole("button", { name: /^close tab$/i }));
    await waitFor(() => expect(screen.queryByRole("tab", { name: /A\.usfm/i })).toBeNull());

    fireEvent.click(screen.getByTestId("usfm-shell-file-A.usfm"));
    await waitFor(() => screen.getByRole("tab", { name: /A\.usfm/i }));
    await waitFor(() => {
      expect(document.querySelector(".cm-content")?.textContent).toContain("saved on disk");
    });
  });

  it.each([
    ["Windows", "\r\n"],
    ["Linux and macOS", "\n"],
  ])("keeps %s line endings when saving", async (_name, lineEnding) => {
    const lines = ["\\id GEN", "\\c 1", "\\p", "\\v 1 hi"];
    const written: string[] = [];
    const host = makeHost([{ id: "f://a", name: "A.usfm", usfm: lines.join(lineEnding) }]);
    host.writeFile = async (_id, content) => {
      written.push(content);
    };
    render(<UsfmShell host={host} />);
    fireEvent.click(await screen.findByTestId("usfm-shell-file-A.usfm"));
    const editor = await waitFor(() => {
      const el = document.querySelector<HTMLElement>(".cm-editor");
      expect(el).toBeTruthy();
      return el!;
    });
    const view = EditorView.findFromDOM(editor)!;

    // Save twice: the second save must not change the line endings either.
    for (const verse of ["\\v 2 new", "\\v 3 newer"]) {
      view.dispatch({ changes: { from: view.state.doc.length, insert: `\n${verse}` } });
      lines.push(verse);
      const save = await screen.findByRole("button", { name: /^save/i });
      await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
      fireEvent.click(save);
      await waitFor(() => expect(written.at(-1)).toBe(lines.join(lineEnding)));
      await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(true));
    }
  });

  it("reports the active file, for the window title", async () => {
    const names: (string | null)[] = [];
    const host = makeHost([{ id: "/test/folder/GEN.usfm", name: "GEN.usfm", usfm: "\\id GEN" }]);
    render(<UsfmShell host={host} onActiveFileChange={(name) => names.push(name)} />);
    fireEvent.click(await screen.findByTestId("usfm-shell-file-GEN.usfm"));
    await waitFor(() => expect(names).toEqual([null, "GEN.usfm"]));
    fireEvent.click(screen.getByRole("button", { name: "Close tab" }));
    await waitFor(() => expect(names).toEqual([null, "GEN.usfm", null]));
  });

  describe("opening a file without its folder", () => {
    /** A host with GEN.usfm in the open folder, and another GEN.usfm elsewhere for the user to pick. */
    function makeStandaloneHost(folderFiles: { id: string; name: string; usfm: string }[]) {
      const writeLog: { id: string; content: string }[] = [];
      const host = makeHost(folderFiles, undefined, writeLog);
      const standalone = { id: "/other/drafts/GEN.usfm", name: "GEN.usfm" };
      const readFile = host.readFile;
      host.readFile = async (id) => (id === standalone.id ? "\\id GEN draft" : readFile(id));
      host.pickFile = async () => standalone;
      return { host, writeLog, standalone };
    }
    const folderFile = { id: "/test/folder/GEN.usfm", name: "GEN.usfm", usfm: "\\id GEN final" };
    const clickOpenFile = () => fireEvent.click(screen.getByTestId("usfm-shell-folder-selector-open-file"));

    it("works with no folder open, and saves to the chosen file", async () => {
      const { host, writeLog, standalone } = makeStandaloneHost([]);
      render(<UsfmShell host={host} />);
      await screen.findByText("No files in folder");
      clickOpenFile();
      const tab = await screen.findByRole("tab", { name: /GEN\.usfm/ });
      expect(tab.getAttribute("title")).toBe(standalone.id);
      expect(tab.textContent).toContain("drafts");

      const view = EditorView.findFromDOM(document.querySelector<HTMLElement>(".cm-editor")!)!;
      expect(view.state.doc.toString()).toBe("\\id GEN draft");
      view.dispatch({ changes: { from: view.state.doc.length, insert: " 2" } });
      const close = await screen.findByRole("button", { name: /close tab \(unsaved/i });
      fireEvent.click(close);
      expect((await screen.findByTestId("unsaved-changes-dialog")).textContent).toContain("GEN.usfm (in drafts)");
      fireEvent.click(screen.getByTestId("unsaved-changes-save"));
      await waitFor(() => expect(writeLog).toEqual([{ id: standalone.id, content: "\\id GEN draft 2" }]));
    });

    it("opens next to a file of the same name from the folder, leaving the folder alone", async () => {
      const { host } = makeStandaloneHost([folderFile]);
      render(<UsfmShell host={host} />);
      fireEvent.click(await screen.findByTestId("usfm-shell-file-GEN.usfm"));
      await screen.findByRole("tab", { name: "GEN.usfm" });
      fireEvent.keyDown(document.body, { key: "o", ctrlKey: true });
      await screen.findByRole("tab", { name: /GEN\.usfm\s*drafts/ });

      expect(screen.getByRole("tab", { name: "GEN.usfm" }).getAttribute("title")).toBe(folderFile.id);
      expect(screen.getByTestId("usfm-shell-folder-selector-label").textContent).toBe("Test folder");
      expect(screen.getAllByTestId(/^usfm-shell-file-GEN/)).toHaveLength(1);
    });

    it("switches to the tab when the chosen file is already open from the folder", async () => {
      const { host } = makeStandaloneHost([folderFile]);
      host.pickFile = async () => ({ id: folderFile.id, name: folderFile.name });
      render(<UsfmShell host={host} />);
      fireEvent.click(await screen.findByTestId("usfm-shell-file-GEN.usfm"));
      await screen.findByRole("tab", { name: "GEN.usfm" });
      clickOpenFile();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(screen.getAllByRole("tab", { name: /GEN\.usfm/ })).toHaveLength(1);
    });

    it("marks a file as standalone only while its folder is not the open one", async () => {
      const { host } = makeStandaloneHost([folderFile]);
      const folderFiles = host.listFiles;
      let otherFolder = false;
      host.listFiles = async () => (otherFolder ? [{ id: "/elsewhere/EXO.usfm", name: "EXO.usfm" }] : folderFiles());
      host.pickFolder = async () => {
        otherFolder = !otherFolder;
      };
      render(<UsfmShell host={host} />);
      fireEvent.click(await screen.findByTestId("usfm-shell-file-GEN.usfm"));
      await screen.findByRole("tab", { name: "GEN.usfm" });

      fireEvent.click(screen.getByTestId("usfm-shell-folder-selector-open"));
      await screen.findByRole("tab", { name: /GEN\.usfm\s*folder/ });

      fireEvent.click(screen.getByTestId("usfm-shell-folder-selector-open"));
      await screen.findByRole("tab", { name: "GEN.usfm" });
    });

    it("does nothing when the user cancels, and shows why picking failed", async () => {
      const { host } = makeStandaloneHost([]);
      host.pickFile = async () => null;
      render(<UsfmShell host={host} />);
      clickOpenFile();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(screen.queryByRole("tab", { name: /GEN/ })).toBeNull();
      expect(screen.queryByTestId("file-error-dialog")).toBeNull();

      host.pickFile = () => Promise.reject("no dialog available");
      clickOpenFile();
      expect((await screen.findByTestId("file-error-dialog")).textContent).toContain("no dialog available");
    });
  });

  it("finds the folder name in Windows and other paths", () => {
    expect(parentFolderName("/home/me/drafts/GEN.usfm")).toBe("drafts");
    expect(parentFolderName("C:\\Bibles\\drafts\\GEN.usfm")).toBe("drafts");
    expect(parentFolderName("GEN.usfm")).toBe("");
  });

  it("lists a blank file and lets the user write in it", async () => {
    const writeLog: { id: string; content: string }[] = [];
    const host = makeHost(
      [
        { id: "f://a", name: "blank.usfm", usfm: "" },
        { id: "f://b", name: "GEN.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" },
      ],
      undefined,
      writeLog,
    );
    render(<UsfmShell host={host} />);
    const blank = await screen.findByTestId("usfm-shell-file-blank.usfm");
    const genesis = screen.getByTestId("usfm-shell-file-GEN.usfm");
    expect(genesis.compareDocumentPosition(blank) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(blank);
    const editor = await waitFor(() => {
      const el = document.querySelector<HTMLElement>(".cm-editor");
      expect(el).toBeTruthy();
      return el!;
    });
    EditorView.findFromDOM(editor)!.dispatch({ changes: { from: 0, insert: "\\id EXO" } });
    const save = await screen.findByRole("button", { name: /^save/i });
    await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(save);
    await waitFor(() => expect(writeLog).toEqual([{ id: "f://a", content: "\\id EXO" }]));
  });

  it("explains why a file cannot be opened, and skips it when searching", async () => {
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 light" },
      { id: "f://b", name: "B.usfm", usfm: "\\id EXO\n\\c 1\n\\p\n\\v 1 light" },
    ]);
    const readFile = host.readFile;
    host.readFilePickerHeader = async () => "\\id GEN";
    host.readFile = async (id) => (id === "f://a" ? Promise.reject("the file is not UTF-8 text") : readFile(id));
    render(<UsfmShell host={host} />);

    fireEvent.click(await screen.findByTestId("usfm-shell-file-A.usfm"));
    const dialog = await screen.findByTestId("file-error-dialog");
    expect(dialog.textContent).toContain("A.usfm could not be opened");
    expect(dialog.textContent).toContain("not UTF-8 text");
    expect(screen.queryByRole("tab", { name: /A\.usfm/i })).toBeNull();
    fireEvent.click(screen.getByTestId("file-error-close"));

    fireEvent.click(screen.getByTestId("usfm-shell-sidebar-tab-search"));
    fireEvent.change(screen.getByLabelText("Search query"), { target: { value: "light" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect((await screen.findByTestId("usfm-shell-search-result-0")).textContent).toContain("B.usfm");
    expect(screen.getByTestId("usfm-shell-search-unreadable").textContent).toContain("A.usfm");
  });

  describe("when a file cannot be saved", () => {
    /** Open A.usfm and edit it. While `failure.reason` is set, writing the file fails. */
    async function openEditedFile(failure: { reason: string | null }) {
      const written: string[] = [];
      const shellRef = createRef<UsfmShellHandle>();
      const host = makeHost([{ id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" }]);
      host.writeFile = async (_id, content) => {
        // Wails rejects with a plain string.
        if (failure.reason) return Promise.reject(failure.reason);
        written.push(content);
      };
      render(<UsfmShell ref={shellRef} host={host} />);
      fireEvent.click(await screen.findByTestId("usfm-shell-file-A.usfm"));
      const editor = await waitFor(() => {
        const el = document.querySelector<HTMLElement>(".cm-editor");
        expect(el).toBeTruthy();
        return el!;
      });
      const view = EditorView.findFromDOM(editor)!;
      view.dispatch({ changes: { from: view.state.doc.length, insert: " more" } });
      // No wait for the text to reach the workspace: saving must use the live editor text.
      await waitFor(() => expect(shellRef.current!.hasUnsavedChanges()).toBe(true));
      return { view, written, shell: shellRef.current! };
    }

    it("shows the reason and keeps the changes after a normal save", async () => {
      const failure: { reason: string | null } = { reason: "open A.usfm: permission denied" };
      const { view, written, shell } = await openEditedFile(failure);

      fireEvent.click(screen.getByRole("button", { name: /^save/i }));
      const dialog = await screen.findByTestId("file-error-dialog");
      expect(dialog.textContent).toContain("A.usfm could not be saved");
      expect(dialog.textContent).toContain("permission denied");
      expect(shell.hasUnsavedChanges()).toBe(true);
      expect(view.state.doc.toString()).toEndWith(" more");

      fireEvent.click(screen.getByTestId("file-error-close"));
      expect(screen.queryByTestId("file-error-dialog")).toBeNull();

      failure.reason = null;
      fireEvent.click(screen.getByRole("button", { name: /^save/i }));
      await waitFor(() => expect(shell.hasUnsavedChanges()).toBe(false));
      expect(written).toHaveLength(1);
      expect(written[0]).toEndWith(" more");
    });

    it("keeps asking when saving fails while closing a tab, then saves once", async () => {
      const failure: { reason: string | null } = { reason: "disk full" };
      const { written } = await openEditedFile(failure);

      fireEvent.click(screen.getByRole("button", { name: /close tab \(unsaved/i }));
      fireEvent.click(await screen.findByTestId("unsaved-changes-save"));
      expect((await screen.findByTestId("unsaved-changes-error")).textContent).toContain("disk full");
      expect(screen.getByRole("tab", { name: /A\.usfm/i })).toBeTruthy();

      failure.reason = null;
      fireEvent.click(screen.getByTestId("unsaved-changes-save"));
      await waitFor(() => expect(screen.queryByRole("tab", { name: /A\.usfm/i })).toBeNull());
      expect(screen.queryByTestId("unsaved-changes-dialog")).toBeNull();
      expect(written).toHaveLength(1);
      expect(written[0]).toEndWith(" more");
    });

    it("does not let the app exit after a failed save, until the user decides", async () => {
      const { shell, written } = await openEditedFile({ reason: "disk full" });

      const exit = shell.confirmExit();
      fireEvent.click(await screen.findByTestId("unsaved-changes-save"));
      await screen.findByTestId("unsaved-changes-error");
      fireEvent.click(screen.getByTestId("unsaved-changes-cancel"));

      await expect(exit).resolves.toBe(false);
      expect(shell.hasUnsavedChanges()).toBe(true);
      expect(written).toHaveLength(0);
    });
  });

  it("reports no unsaved changes when all tabs are clean", async () => {
    const shellRef = createRef<UsfmShellHandle>();
    const host = makeHost([
      { id: "f://a", name: "A.usfm", usfm: "\\id GEN\n\\c 1\n\\p\n\\v 1 hi" },
    ]);
    render(<UsfmShell ref={shellRef} host={host} />);
    await waitFor(() => screen.getByTestId("usfm-shell-file-A.usfm"));
    expect(shellRef.current?.hasUnsavedChanges()).toBe(false);
    await expect(shellRef.current!.confirmExit()).resolves.toBe(true);
  });
});
