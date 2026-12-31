import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it } from "bun:test";
import { createRef } from "react";
import { EditorView } from "@codemirror/view";
import { act, fireEvent, render, screen, waitFor, within } from "./testing-react.ts";
import { UsfmShell, type UsfmShellHandle } from "../src/components/usfm-shell/UsfmShell.js";
import type { CompanionFileKind, UsfmShellHost } from "../src/components/usfm-shell/host.js";
import { serializePalette } from "../src/components/character-palette/palette-model.js";
import { parseReview, REVIEW_SCHEMA_TEXT, serializeReview, type Finding } from "../src/components/review/review-model.js";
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
    click("findings-clear-filters");
    expect(rows()).toHaveLength(3);
    expect(screen.queryByTestId("findings-clear-filters")).toBeNull();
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

  const clickRow = (place: string) =>
    act(async () => fireEvent.click(rows().find((r) => r.textContent!.startsWith(place))!.querySelector("button")!));
  /** The rest of the line that the cursor is on, in the only open editor. */
  const atCursor = async () => {
    const editor = await waitFor(() => {
      const found = document.querySelectorAll<HTMLElement>(".cm-editor");
      expect(found).toHaveLength(1);
      return EditorView.findFromDOM(found[0]!)!;
    });
    return editor.state.sliceDoc(editor.state.selection.main.from).split("\n")[0];
  };
  const places = (...list: string[]) =>
    serializeReview({
      findings: list.map((place) => {
        const [book, chapter, verse] = place.split(/[ :]/);
        return finding(place || "bible", { book: book || undefined, chapter, verse });
      }),
    });

  it("goes to the place of a finding, opening the file", async () => {
    const { host } = makeHost({ "/a/x.usfmrev": places("", "GEN", "GEN 1", "GEN 1:2") });
    const readFile = host.readFile.bind(host);
    // Offsets must be those of the editor, which has one character per line break.
    host.readFile = async (id) => (await readFile(id))?.replaceAll("\n", "\r\n") ?? null;
    render(<UsfmShell host={host} />);
    openPanels();
    await screen.findByTestId("findings-list");
    await waitFor(() => expect(screen.queryByTestId("findings-other-folder")).toBeNull());
    await clickRow("Whole Bible");
    expect(document.querySelector(".cm-editor")).toBeNull();
    await clickRow("GEN 1:2");
    await waitFor(async () => expect(await atCursor()).toBe("\\v 2 there"));
    await clickRow("GEN 1No");
    await waitFor(async () => expect(await atCursor()).toBe("\\c 1"));
    await clickRow("GENNo");
    await waitFor(async () => expect(await atCursor()).toBe("\\id GEN"));
    expect(screen.queryByTestId("findings-problem")).toBeNull();
  });

  it("says why a place can't be found", async () => {
    const { host } = makeHost({ "/a/x.usfmrev": places("GEN 1:9", "GEN 7", "EXO") });
    render(<UsfmShell host={host} />);
    openPanels();
    await screen.findByTestId("findings-list");
    const problem = () => screen.queryByTestId("findings-problem")?.textContent;
    await clickRow("GEN 1:9");
    expect(problem()).toBe("GEN.usfm has no verse 9 in chapter 1.");
    setField("Verse", "2"); // no longer about that place
    expect(problem()).toBeUndefined();
    await clickRow("GEN 7");
    expect(problem()).toBe("GEN.usfm has no chapter 7.");
    await clickRow("EXO");
    expect(problem()).toBe("No file in this folder has the book EXO.");
    expect(document.querySelector(".cm-editor")).toBeNull();
  });

  it("says so when two files have the book", async () => {
    const { host } = makeHost({ "/a/x.usfmrev": places("GEN") });
    host.listFiles = async () => ["GEN.usfm", "copy.usfm"].map((name) => ({ id: `/a/${name}`, name }));
    host.readFile = async () => GEN;
    host.readFilePickerHeader = async () => "\\id GEN";
    render(<UsfmShell host={host} />);
    openPanels();
    await screen.findByTestId("findings-list");
    await clickRow("GEN");
    expect(screen.getByTestId("findings-problem").textContent).toBe(
      "Several files have the book GEN: copy.usfm, GEN.usfm.",
    );
  });

  it("does not go to files of another folder, and offers to open the review's own", async () => {
    const { host } = makeHost({ "/b/x.usfmrev": places("GEN 1:2") });
    host.pickCompanion = async (kind) => host.readCompanion(kind, "/b/x.usfmrev");
    render(<UsfmShell host={host} />);
    openPanels();
    await act(async () => click("review-load"));
    await clickRow("GEN");
    expect(document.querySelector(".cm-editor")).toBeNull();
    fireEvent.click(screen.getByLabelText("Resolved: GEN 1:2"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Open its folder" })));
    expect(screen.queryByTestId("findings-other-folder")).toBeNull();
    // The review stays open with its changes, so there is nothing to ask.
    expect(screen.queryByTestId("unsaved-changes-dialog")).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>("Resolved: GEN 1:2").checked).toBe(true);
    await clickRow("GEN");
    await waitFor(async () => expect(await atCursor()).toBe("\\v 2 there"));
  });

  it("puts the name from the settings on new comments only", async () => {
    const { host } = await renderReview();
    fireEvent.click(rows()[1]!.querySelector("button")!);
    const details = () => screen.getByTestId("finding-details").textContent!;
    expect(details()).toContain("enter it in the settings");
    fireEvent.click(screen.getByRole("button", { name: "Add comment" }));
    setField("Comment 2", "Without a name");

    click("usfm-shell-sidebar-settings");
    // Typed key by key: the last save must win, even if an earlier one is slow.
    const saveSettings = host.saveSettings.bind(host);
    host.saveSettings = async (next) => {
      await new Promise((resolve) => setTimeout(resolve, next.reviewerName === "R" ? 20 : 0));
      await saveSettings(next);
    };
    for (const value of ["R", "Ruth"]) {
      fireEvent.change(screen.getByTestId("settings-reviewer-name"), { target: { value } });
    }
    await waitFor(async () => expect(await host.loadSettings()).toMatchObject({ reviewerName: "Ruth" }));

    fireEvent.click(screen.getByRole("button", { name: "Add comment" }));
    setField("Comment 3", "With a name");
    expect(details()).not.toContain("enter it in the settings");
    expect(details().match(/Ruth/g)).toHaveLength(1);
    await act(async () => click("review-save"));
    const saved = parseReview((await host.readCompanion("review", "/a/x.usfmrev")).content);
    expect(saved.findings[0]!.comments).toMatchObject([
      { text: "Typo", author: undefined, date: undefined },
      { text: "Without a name", author: undefined, date: expect.any(String) },
      { text: "With a name", author: "Ruth", date: expect.any(String) },
    ]);
  });

  it("exports the schema, also without a review, and says when that fails", async () => {
    const { host } = makeHost();
    const exported: string[] = [];
    host.exportReviewSchema = async (content) => void exported.push(content);
    render(<UsfmShell host={host} />);
    openPanels();
    await act(async () => click("review-export-schema"));
    expect(exported).toEqual([REVIEW_SCHEMA_TEXT]);
    host.exportReviewSchema = () => Promise.reject("disk full");
    click("review-new");
    await act(async () => click("review-export-schema"));
    expect(screen.getByTestId("file-error-dialog").textContent).toContain("disk full");
  });
});
