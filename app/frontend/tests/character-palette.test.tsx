import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it } from "bun:test";
import { createRef } from "react";
import { undo } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor } from "./testing-react.ts";
import { UsfmShell, type UsfmShellHandle } from "../src/components/usfm-shell/UsfmShell.js";
import type { UsfmShellHost, UsfmShellCompanionFile } from "../src/components/usfm-shell/host.js";
import { serializePalette } from "../src/components/character-palette/palette-model.js";
import { createFixtureUsfmShellHost } from "./fixture-host.ts";

const GEN = "\\id GEN\n\\c 1\n\\p\n\\v 1 hi";

/** The text of a palette file with the characters in `list`, which are separated by spaces. */
const json = (list: string) => serializePalette(list.split(" "));

function paletteFile(folder: string, list: string, name = "characters.charpal"): UsfmShellCompanionFile {
  return { path: `${folder}/${name}`, name, content: json(list) };
}

/**
 * Two folders, /a and /b, and palette files by path, each with its characters separated by
 * spaces. "Open new folder" switches to the other folder.
 */
function makePaletteHost(palettes: Record<string, string> = {}) {
  const folder = (path: string) => ({
    path,
    label: path,
    files: [{ entry: { id: `${path}/GEN.usfm`, name: "GEN.usfm" }, usfm: GEN }],
  });
  const host: UsfmShellHost = createFixtureUsfmShellHost({ folders: [folder("/a"), folder("/b")] });
  const contents = new Map(Object.entries(palettes).map(([path, list]) => [path, json(list)]));
  const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
  const saved: { path: string; content: string }[] = [];
  const saveAsCalls: { currentPath: string; folderPath: string }[] = [];
  host.listFolderCompanions = async (kind) => ({
    folderPath: host.folderPath,
    files: (kind === "palette" ? [...contents.keys()] : [])
      .filter((path) => path === `${host.folderPath}/${nameOf(path)}`)
      .map((path) => ({ id: path, name: nameOf(path) })),
  });
  host.readCompanion = async (_kind, path) => ({ path, name: nameOf(path), content: contents.get(path)! });
  host.saveCompanion = async (path, content) => {
    saved.push({ path, content });
    contents.set(path, content);
  };
  host.saveCompanionAs = async ({ currentPath, folderPath, content }) => {
    saveAsCalls.push({ currentPath, folderPath });
    const path = `${folderPath}/characters.charpal`;
    await host.saveCompanion(path, content);
    return { path, name: "characters.charpal", content };
  };
  return { host, contents, saved, saveAsCalls };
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
    render(<UsfmShell host={makePaletteHost({ "/a/x.charpal": "é ñ ʼ" }).host} />);
    openPanel();
    await waitFor(() => expect(cellTexts()).toEqual(["é", "ñ", "ʼ"]));
    expect(cells()[2]!.title).toBe("U+02BC");
    await switchFolder();
    await screen.findByText("No character palette is loaded.");
  });

  it("inserts over the selection as one undoable edit", async () => {
    render(<UsfmShell host={makePaletteHost({ "/a/x.charpal": "é ñ" }).host} />);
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
    render(<UsfmShell host={makePaletteHost({ "/a/x.charpal": "é" }).host} />);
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
    const { host, saved } = makePaletteHost({ "/a/x.charpal": "é ñ ʼ" });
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
    expect(saved).toEqual([{ path: "/a/x.charpal", content: json("ñ é ʼ ø") }]);
  });

  it("moves a character by dragging", async () => {
    render(<UsfmShell host={makePaletteHost({ "/a/x.charpal": "a b c" }).host} />);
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
    expect(saved[0]!.content).toBe(json("ʼ"));
    expect(screen.getByTestId("character-palette-name").textContent).toBe("characters.charpal");
  });

  it("keeps a palette the user loaded, unless the new folder has its own", async () => {
    const { host } = makePaletteHost({ "/b/x.charpal": "ñ" });
    host.pickCompanion = async () => paletteFile("/elsewhere", "ø", "mine.charpal");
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

  it("lists the palettes of a folder with several, and loads the one the user picks", async () => {
    const { host } = makePaletteHost({ "/a/x.charpal": "é", "/a/y.charpal": "ñ", "/b/x.charpal": "ø" });
    render(<UsfmShell host={host} />);
    openPanel();
    const list = await screen.findByTestId("character-palette-folder-list");
    expect([...list.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["x.charpal", "y.charpal"]);
    expect(screen.getByText("No character palette is loaded.")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "y.charpal" })));
    expect(cellTexts()).toEqual(["ñ"]);
    expect(screen.getByRole("button", { name: "y.charpal" }).getAttribute("aria-current")).toBe("true");

    // Picking another one asks about unsaved changes first.
    addCharacter("å");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "x.charpal" })));
    await act(async () => click("unsaved-changes-cancel"));
    expect(cellTexts()).toEqual(["ñ", "å"]);
  });

  it("closes a folder's own palette in a folder with several, but keeps the user's", async () => {
    const { host } = makePaletteHost({ "/a/x.charpal": "é", "/b/x.charpal": "ñ", "/b/y.charpal": "ø" });
    host.pickCompanion = async () => paletteFile("/elsewhere", "å", "mine.charpal");
    render(<UsfmShell host={host} />);
    openPanel();
    await waitFor(() => expect(cellTexts()).toEqual(["é"]));
    expect(screen.queryByTestId("character-palette-folder-list")).toBeNull();
    await switchFolder();
    await screen.findByText("No character palette is loaded.");

    await switchFolder(); // back to /a
    await waitFor(() => expect(cellTexts()).toEqual(["é"]));
    await act(async () => click("character-palette-load"));
    await switchFolder();
    expect(cellTexts()).toEqual(["å"]);
    expect(screen.getByTestId("character-palette-folder-list")).toBeTruthy();
  });

  it("lists a palette that was just saved in the folder", async () => {
    const { host } = makePaletteHost({ "/a/x.charpal": "é" });
    render(<UsfmShell host={host} />);
    openPanel();
    await waitFor(() => expect(cells()).toHaveLength(1));
    await act(async () => click("character-palette-save-as"));
    expect(screen.getByTestId("character-palette-folder-list").textContent).toBe("x.charpalcharacters.charpal");
  });

  it("gives the reason when the folder's palette has the wrong structure", async () => {
    const { host, contents } = makePaletteHost();
    contents.set("/a/x.charpal", "é ñ");
    render(<UsfmShell host={host} />);
    expect((await screen.findByTestId("file-error-dialog")).textContent).toContain("not valid JSON");
    openPanel();
    expect(screen.getByText("No character palette is loaded.")).toBeTruthy();
  });

  it("asks before a folder change loses edits, and keeps them on cancel", async () => {
    const { host, saved } = makePaletteHost({ "/a/x.charpal": "é", "/b/x.charpal": "ñ" });
    render(<UsfmShell host={host} />);
    openPanel();
    await waitFor(() => expect(cellTexts()).toEqual(["é"]));
    addCharacter("ø");
    await switchFolder();
    await act(async () => click("unsaved-changes-cancel"));
    expect(cellTexts()).toEqual(["é", "ø"]);
    await switchFolder(); // back to /a, where it came from, so nothing is lost
    expect(screen.queryByTestId("unsaved-changes-dialog")).toBeNull();
    expect(cellTexts()).toEqual(["é", "ø"]);
    await switchFolder();
    await act(async () => click("unsaved-changes-save"));
    expect(saved).toEqual([{ path: "/a/x.charpal", content: json("é ø") }]);
    expect(screen.queryByTestId("unsaved-changes-dialog")).toBeNull();
  });

  it("asks before exiting, and stays open when saving is canceled", async () => {
    const { host } = makePaletteHost();
    host.saveCompanionAs = async () => null;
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
    const { host } = makePaletteHost({ "/a/x.charpal": "é" });
    host.pickCompanion = () => Promise.reject("the file is not UTF-8 text");
    host.saveCompanion = () => Promise.reject("disk full");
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
