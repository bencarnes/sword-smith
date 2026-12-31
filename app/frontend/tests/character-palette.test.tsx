import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it } from "bun:test";
import { createRef } from "react";
import { undo } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor } from "./testing-react.ts";
import { UsfmShell, type UsfmShellHandle } from "../src/components/usfm-shell/UsfmShell.js";
import type { UsfmShellHost, UsfmShellPaletteFile } from "../src/components/usfm-shell/host.js";
import { createFixtureUsfmShellHost } from "./fixture-host.ts";

const GEN = "\\id GEN\n\\c 1\n\\p\n\\v 1 hi";

function paletteFile(folder: string, content: string, name = "characterpalette.txt"): UsfmShellPaletteFile {
  return { path: `${folder}/${name}`, name, content };
}

/** Two folders, /a and /b, that have the given palettes. "Open new folder" switches to the other one. */
function makePaletteHost(palettes: Record<string, string> = {}) {
  const folder = (path: string) => ({
    path,
    label: path,
    files: [{ entry: { id: `${path}/GEN.usfm`, name: "GEN.usfm" }, usfm: GEN }],
  });
  const host: UsfmShellHost = createFixtureUsfmShellHost({ folders: [folder("/a"), folder("/b")] });
  const saved: { path: string; content: string }[] = [];
  const saveAsCalls: { currentPath: string; folderPath: string }[] = [];
  host.loadFolderPalette = async () => {
    const content = palettes[host.folderPath];
    return {
      folderPath: host.folderPath,
      file: content == null ? null : paletteFile(host.folderPath, content),
    };
  };
  host.savePalette = async (path, content) => {
    saved.push({ path, content });
  };
  host.savePaletteAs = async ({ currentPath, folderPath, content }) => {
    saveAsCalls.push({ currentPath, folderPath });
    const file = paletteFile(folderPath, content);
    saved.push({ path: file.path, content });
    return file;
  };
  return { host, saved, saveAsCalls };
}

const openPanel = () => fireEvent.click(screen.getByRole("tab", { name: "Character palette" }));
const cells = () =>
  [...document.querySelectorAll<HTMLButtonElement>("[data-palette-index]")];
const cellTexts = () => cells().map((c) => c.textContent);
const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));
const switchFolder = async () => {
  click("usfm-shell-sidebar-tab-files");
  await act(async () => click("usfm-shell-folder-selector-open"));
  openPanel();
};
const addCharacter = (text: string) => {
  if (!screen.queryByTestId("character-palette-add-input")) click("character-palette-edit");
  const input = screen.getByTestId("character-palette-add-input");
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(input.closest("form")!);
};
const openGenesis = async () => {
  fireEvent.click(await screen.findByTestId("usfm-shell-file-GEN.usfm"));
  return waitFor(() => {
    const editor = document.querySelector<HTMLElement>(".cm-editor");
    expect(editor).toBeTruthy();
    return EditorView.findFromDOM(editor!)!;
  });
};

describe("character palette", () => {
  it("has its button just below Search", () => {
    render(<UsfmShell host={makePaletteHost().host} />);
    const names = screen.getAllByRole("tab").map((t) => t.getAttribute("aria-label"));
    expect(names.slice(0, 3)).toEqual(["Files", "Search", "Character palette"]);
  });

  it("shows the folder's palette, and none for a folder without one", async () => {
    render(<UsfmShell host={makePaletteHost({ "/a": "é ñ\nʼ" }).host} />);
    openPanel();
    await waitFor(() => expect(cellTexts()).toEqual(["é", "ñ", "ʼ"]));
    expect(cells()[2]!.title).toBe("U+02BC");
    await switchFolder();
    await screen.findByText("No character palette is loaded.");
  });

  it("inserts over the selection as one undoable edit", async () => {
    render(<UsfmShell host={makePaletteHost({ "/a": "é ñ" }).host} />);
    const view = await openGenesis();
    openPanel();
    await waitFor(() => expect(cells()[0]?.disabled).toBe(false));
    const end = view.state.doc.length;
    act(() => view.dispatch({ selection: { anchor: end - 2, head: end } }));
    // happy-dom reports selection changes in the middle of an update when the editor has the focus.
    const blur = () => act(() => view.contentDOM.blur());
    fireEvent.click(cells()[0]!);
    expect(view.hasFocus).toBe(true);
    blur();
    fireEvent.click(cells()[1]!);
    expect(view.state.doc.toString()).toBe(GEN.replace("hi", "éñ"));
    expect(view.state.selection.main.head).toBe(end);
    blur();
    act(() => void undo(view));
    expect(view.state.doc.toString()).toBe(GEN.replace("hi", "é"));
    act(() => void undo(view));
    expect(view.state.doc.toString()).toBe(GEN);
  });

  it("cannot insert without an editor", async () => {
    render(<UsfmShell host={makePaletteHost({ "/a": "é" }).host} />);
    openPanel();
    await waitFor(() => expect(cells()).toHaveLength(1));
    expect(cells()[0]!.disabled).toBe(true);

    click("usfm-shell-sidebar-tab-files");
    await openGenesis();
    openPanel();
    await waitFor(() => expect(cells()[0]!.disabled).toBe(false));

    // Cycle through the view modes: only the preview alone has no editor.
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /^Switch to .* view$/ }));
      expect(cells()[0]!.disabled).toBe(document.querySelector(".cm-editor") == null);
    }
    click("usfm-shell-sidebar-settings");
    await waitFor(() => expect(cells()[0]!.disabled).toBe(true));
  });

  it("adds, moves and removes characters, and saves to the same file", async () => {
    const { host, saved } = makePaletteHost({ "/a": "é ñ\nʼ\n" });
    render(<UsfmShell host={host} />);
    openPanel();
    await waitFor(() => expect(cells()).toHaveLength(3));
    addCharacter("ø é å");
    expect(cellTexts()).toEqual(["é", "ñ", "ʼ", "ø", "å"]);
    fireEvent.click(cells()[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Move later" }));
    expect(cellTexts()).toEqual(["ñ", "é", "ʼ", "ø", "å"]);
    fireEvent.click(cells()[4]!);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByLabelText("Unsaved changes")).toBeTruthy();
    click("character-palette-save");
    await waitFor(() => expect(screen.queryByLabelText("Unsaved changes")).toBeNull());
    expect(saved).toEqual([{ path: "/a/characterpalette.txt", content: "ñ é\nʼ ø\n" }]);
  });

  it("moves a character by dragging", async () => {
    render(<UsfmShell host={makePaletteHost({ "/a": "a b c" }).host} />);
    openPanel();
    await waitFor(() => expect(cells()).toHaveLength(3));
    click("character-palette-edit");
    const original = document.elementFromPoint;
    document.elementFromPoint = () => cells()[2]!;
    try {
      fireEvent.pointerDown(cells()[0]!, { button: 0, clientX: 0, clientY: 0 });
      fireEvent.pointerMove(window, { clientX: 60, clientY: 0 });
      fireEvent.pointerUp(window, { clientX: 60, clientY: 0 });
    } finally {
      document.elementFromPoint = original;
    }
    expect(cellTexts()).toEqual(["b", "c", "a"]);
  });

  it("starts a new palette and suggests saving it in the open folder", async () => {
    const { host, saved, saveAsCalls } = makePaletteHost();
    render(<UsfmShell host={host} />);
    openPanel();
    await act(async () => click("character-palette-new"));
    addCharacter("ʼ");
    await act(async () => click("character-palette-save"));
    expect(saveAsCalls).toEqual([{ currentPath: "", folderPath: "/a" }]);
    expect(saved[0]!.content).toBe("ʼ");
    expect(screen.getByTestId("character-palette-name").textContent).toBe("characterpalette.txt");
  });

  it("keeps a palette the user loaded, unless the new folder has its own", async () => {
    const { host } = makePaletteHost({ "/b": "ñ" });
    host.pickPalette = async () => paletteFile("/elsewhere", "ø", "mine.txt");
    render(<UsfmShell host={host} />);
    await switchFolder();
    await waitFor(() => expect(cellTexts()).toEqual(["ñ"]));
    await act(async () => click("character-palette-load"));
    expect(cellTexts()).toEqual(["ø"]);
    await switchFolder(); // to /a, which has none
    expect(cellTexts()).toEqual(["ø"]);
    await switchFolder(); // back to /b
    await waitFor(() => expect(cellTexts()).toEqual(["ñ"]));
  });

  it("asks before a folder change loses edits, and keeps them on cancel", async () => {
    const { host, saved } = makePaletteHost({ "/a": "é", "/b": "ñ" });
    render(<UsfmShell host={host} />);
    openPanel();
    await waitFor(() => expect(cellTexts()).toEqual(["é"]));
    addCharacter("ø");
    await switchFolder();
    await act(async () => click("unsaved-changes-cancel"));
    expect(cellTexts()).toEqual(["é", "ø"]);
    await switchFolder(); // back to /a
    await act(async () => click("unsaved-changes-save"));
    expect(saved).toEqual([{ path: "/a/characterpalette.txt", content: "é ø" }]);
    expect(screen.queryByTestId("unsaved-changes-dialog")).toBeNull();
  });

  it("asks before exiting, and stays open when saving is canceled", async () => {
    const { host } = makePaletteHost();
    host.savePaletteAs = async () => null;
    const shell = createRef<UsfmShellHandle>();
    render(<UsfmShell ref={shell} host={host} />);
    openPanel();
    await act(async () => click("character-palette-new"));
    expect(shell.current!.hasUnsavedChanges()).toBe(false);
    addCharacter("ø");
    expect(shell.current!.hasUnsavedChanges()).toBe(true);
    let exit!: Promise<boolean>;
    act(() => {
      exit = shell.current!.confirmExit();
    });
    await act(async () => click("unsaved-changes-save"));
    expect(screen.getByTestId("unsaved-changes-dialog")).toBeTruthy();
    await act(async () => click("unsaved-changes-cancel"));
    expect(await exit).toBe(false);
  });

  it("gives the reason when a palette cannot be loaded or saved", async () => {
    const { host } = makePaletteHost({ "/a": "é" });
    host.pickPalette = () => Promise.reject("the file is not UTF-8 text");
    host.savePalette = () => Promise.reject("disk full");
    render(<UsfmShell host={host} />);
    openPanel();
    await waitFor(() => expect(cells()).toHaveLength(1));
    await act(async () => click("character-palette-load"));
    expect(screen.getByTestId("file-error-dialog").textContent).toContain("not UTF-8");
    click("file-error-close");
    addCharacter("ø");
    await act(async () => click("character-palette-save"));
    expect(screen.getByTestId("file-error-dialog").textContent).toContain("disk full");
    expect(cellTexts()).toEqual(["é", "ø"]);
    expect(screen.getByLabelText("Unsaved changes")).toBeTruthy();
  });
});
