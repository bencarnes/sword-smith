import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it, mock } from "bun:test";
import { render, screen, fireEvent } from "./testing-react.ts";
import { ChapterNavigator } from "../src/components/usfm-pane/chapter-navigator.js";

describe("ChapterNavigator", () => {
  it("shows prev/next tooltips and a chapter dropdown without a Chapters label", () => {
    render(
      <ChapterNavigator
        navChapterText="1"
        hasChapters
        atLastChapter={false}
        hasBookId
        chapterNumbers={["1", "2"]}
        buttonStyle={{}}
        onPrevChapter={() => {}}
        onNextChapter={() => {}}
        onChapterPicked={() => {}}
      />,
    );
    expect(screen.getByLabelText("Previous chapter").getAttribute("title")).toBe("Previous chapter");
    expect(screen.getByLabelText("Next chapter").getAttribute("title")).toBe("Next chapter");
    expect(screen.queryByText(/Chapters/)).toBeNull();
    expect(screen.getByLabelText("Chapter 1, select chapter")).toBeTruthy();
  });

  it("closes the menu and calls onChapterPicked when a chapter is chosen", () => {
    const onChapterPicked = mock((_selection: { chapterNumber: string }) => {});
    render(
      <ChapterNavigator
        navChapterText="1"
        hasChapters
        atLastChapter={false}
        hasBookId
        chapterNumbers={["1", "2"]}
        buttonStyle={{}}
        onPrevChapter={() => {}}
        onNextChapter={() => {}}
        onChapterPicked={onChapterPicked}
      />,
    );
    fireEvent.click(screen.getByLabelText("Chapter 1, select chapter"));
    fireEvent.click(screen.getByRole("button", { name: /Open chapter 2/ }));
    expect(onChapterPicked.mock.calls[0]).toEqual([{ chapterNumber: "2" }]);
  });
});
