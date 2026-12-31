import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it } from "bun:test";
import { createRef } from "react";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "./testing-react.ts";
import { UsfmShell, type UsfmShellHandle } from "../src/components/usfm-shell/UsfmShell.js";
import type { CompanionFileKind, UsfmShellHost } from "../src/components/usfm-shell/host.js";
import { serializePalette } from "../src/components/character-palette/palette-model.js";
import { parseReview, serializeReview, type Finding } from "../src/components/review/review-model.js";
import { createFixtureUsfmShellHost } from "./fixture-host.ts";

const GEN = "\\id GEN\n\\c 1\n\\p\n\\v 1 hi\n\\v 2 there";

const finding = (id: string, rest: Partial<Finding> = {}): Finding => ({ id, resolved: false, comments: [], ...rest });
const FINDINGS = [
  finding("b", { book: "GEN", chapter: "1", verse: "2", type: "Spelling", comments: [{ text: "Typo" }] }),
  finding("a", { comments: [{ text: "Check all names" }], resolved: true }),
  finding("c", { book: "EXO", type: "style" }),
];

/** Folders /a and /b, with companion files by path. "Open new folder" switches between them. */
function makeHost(files: Record<string, string> = {}) {
  const folder = (path: string) => ({
    path,
    label: path,
    files: [{ entry: { id: `${path}/GEN.usfm`, name: "GEN.usfm" }, usfm: GEN }],
  });
  const host: UsfmShellHost = createFixtureUsfmShellHost({ folders: [folder("/a"), folder("/b")] });
  const contents = new Map(Object.entries(files));
  const extension: Record<CompanionFileKind, string> = { palette: ".charpal", review: ".usfmrev" };
  host.listFolderCompanions = async (kind) => ({
    folderPath: host.folderPath,
    files: [...contents.keys()]
      .filter((path) => path.startsWith(`${host.folderPath}/`) && path.endsWith(extension[kind]))
      .map((path) => ({ id: path, name: path.slice(3) })),
  });
  host.readCompanion = async (_kind, path) => ({ path, name: path.slice(3), content: contents.get(path)! });
  host.saveCompanion = async (path, content) => void contents.set(path, content);
  host.saveCompanionAs = async ({ kind, folderPath, content }) => {
    const path = `${folderPath}/new${extension[kind]}`;
    contents.set(path, content);
    return { path, name: `new${extension[kind]}`, content };
  };
  return { host, contents };
}

const click = (testId: string) => fireEvent.click(screen.getByTestId(testId));
const openPanels = () => {
  fireEvent.click(screen.getByRole("tab", { name: "Review" }));
  fireEvent.click(screen.getByRole("tab", { name: "Findings" }));
};
const rows = () => [...screen.getByTestId("findings-list").querySelectorAll("li")];
const rowTexts = () => rows().map((r) => r.querySelector("button")!.textContent);
const setField = (label: string, value: string) => {
  const field = within(screen.getByTestId("finding-details")).getByLabelText(label);
  fireEvent.change(field, { target: { value } });
  return field;
};
const renderReview = async () => {
  const made = makeHost({ "/a/x.usfmrev": serializeReview({ findings: FINDINGS }) });
  render(<UsfmShell host={made.host} />);
  openPanels();
  await screen.findByTestId("findings-list");
  return made;
};

describe("review", () => {
  it("has its button below the character palette", () => {
    render(<UsfmShell host={makeHost().host} />);
    const names = screen.getAllByRole("tab").map((t) => t.getAttribute("aria-label"));
    expect(names).toEqual(["Files", "Search", "Character palette", "Review", "Errors", "Findings"]);
  });

  it("lists the findings of the folder's review by place", async () => {
    await renderReview();
    expect(rowTexts()).toEqual(["Whole BibleCheck all names", "GEN 1:2SpellingTypo", "EXOstyleNo comment"]);
    expect(screen.queryByLabelText("Unsaved changes")).toBeNull();
  });

  it("filters the list, and says how many are hidden", async () => {
    await renderReview();
    expect(screen.getByTestId("findings-hidden").textContent).toBe("");
    fireEvent.click(screen.getByLabelText("Show resolved"));
    expect(rows()).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Spelling" }));
    expect(rowTexts()).toEqual(["GEN 1:2SpellingTypo"]);
    expect(screen.getByTestId("findings-hidden").textContent).toBe("2 of 3 hidden by the filters");
    fireEvent.click(screen.getByRole("button", { name: "style" }));
    expect(rows()).toHaveLength(2);
  });

  it("marks a finding resolved in the list and saves it", async () => {
    const { contents } = await renderReview();
    fireEvent.click(screen.getByLabelText("Resolved: GEN 1:2"));
    expect(screen.getByLabelText("Unsaved changes")).toBeTruthy();
    await act(async () => click("review-save"));
    expect(parseReview(contents.get("/a/x.usfmrev")!).findings.map((f) => f.resolved)).toEqual([true, true, false]);
    expect(screen.queryByLabelText("Unsaved changes")).toBeNull();
    fireEvent.click(screen.getByLabelText("Resolved: GEN 1:2"));
    expect(screen.getByLabelText<HTMLInputElement>("Resolved: GEN 1:2").checked).toBe(false);
  });

  it("shows a finding in the sidebar when it is clicked, and edits it", async () => {
    await renderReview();
    fireEvent.click(screen.getByRole("tab", { name: "Files" }));
    fireEvent.click(rows()[1]!.querySelector("button")!);
    setField("Type", " accuracy ");
    setField("Comment 1", "Wrong word");
    fireEvent.blur(setField("Verse", ""));
    expect(rowTexts()[1]).toBe("GEN 1:2accuracyWrong word");
    setField("Verse", "3a");
    expect(rowTexts()[1]).toStartWith("GEN 1:3a");
    setField("About", "chapter");
    expect(rowTexts()[1]).toStartWith("GEN 1accuracy");
    fireEvent.click(screen.getByRole("button", { name: "Add comment" }));
    setField("Comment 2", "Second");
    fireEvent.click(screen.getByRole("button", { name: "Remove comment 1" }));
    expect(rowTexts()[1]).toBe("GEN 1accuracySecond");
  });

  it("asks before removing a finding with comments", async () => {
    await renderReview();
    fireEvent.click(rows()[2]!.querySelector("button")!); // no comments
    click("finding-remove");
    expect(rows()).toHaveLength(2);
    fireEvent.click(rows()[1]!.querySelector("button")!);
    click("finding-remove");
    expect(rows()).toHaveLength(2);
    click("finding-remove-confirm");
    expect(rowTexts()).toEqual(["Whole BibleCheck all names"]);
    expect(screen.queryByTestId("finding-details")).toBeNull();
  });

  it("starts a review, with a finding at the verse of the cursor", async () => {
    const { host, contents } = makeHost();
    render(<UsfmShell host={host} />);
    fireEvent.click(await screen.findByTestId("usfm-shell-file-GEN.usfm"));
    const view = await waitFor(() => {
      const editor = document.querySelector<HTMLElement>(".cm-editor");
      expect(editor).toBeTruthy();
      return EditorView.findFromDOM(editor!)!;
    });
    act(() => view.dispatch({ selection: { anchor: GEN.length } }));
    openPanels();
    click("review-new");
    click("review-add-finding");
    expect(rowTexts()).toEqual(["GEN 1:2No comment"]);
    setField("Comment 1", "Hm");
    await act(async () => click("review-save"));
    expect(parseReview(contents.get("/a/new.usfmrev")!).findings).toMatchObject([
      { book: "GEN", chapter: "1", verse: "2", comments: [{ text: "Hm" }] },
    ]);
    expect(screen.getByTestId("review-name").textContent).toBe("new.usfmrev");
  });

  it("asks about the palette and the review one after the other when the folder changes", async () => {
    const { host, contents } = makeHost({
      "/a/x.usfmrev": serializeReview({ findings: FINDINGS }),
      "/a/x.charpal": serializePalette(["é"]),
    });
    const shell = createRef<UsfmShellHandle>();
    render(<UsfmShell ref={shell} host={host} />);
    openPanels();
    fireEvent.click(await screen.findByLabelText("Resolved: EXO"));
    fireEvent.click(screen.getByRole("tab", { name: "Character palette" }));
    click("character-palette-edit");
    const input = screen.getByTestId("character-palette-add-input");
    fireEvent.change(input, { target: { value: "ø" } });
    fireEvent.submit(input.closest("form")!);
    fireEvent.click(screen.getByRole("tab", { name: "Files" }));
    await act(async () => click("usfm-shell-folder-selector-open"));
    for (let i = 0; i < 2; i++) await act(async () => click("unsaved-changes-save"));
    expect(screen.queryByTestId("unsaved-changes-dialog")).toBeNull();
    expect(contents.get("/a/x.charpal")).toContain("ø");
    expect(parseReview(contents.get("/a/x.usfmrev")!).findings[2]!.resolved).toBe(true);
    expect(shell.current!.hasUnsavedChanges()).toBe(false);
    expect(screen.getByTestId("findings-panel").textContent).toContain("No review is loaded");
  });

  it("gives the reasons when both the palette and the review are refused", async () => {
    render(<UsfmShell host={makeHost({ "/a/x.usfmrev": "{}", "/a/x.charpal": "{}" }).host} />);
    const texts: string[] = [];
    for (let i = 0; i < 2; i++) {
      texts.push((await screen.findByTestId("file-error-dialog")).textContent!);
      click("file-error-close");
    }
    expect(texts.sort()).toEqual([
      expect.stringContaining("The character palette could not be loaded"),
      expect.stringContaining("The review could not be loaded"),
    ]);
    expect(screen.queryByTestId("file-error-dialog")).toBeNull();
  });
});
