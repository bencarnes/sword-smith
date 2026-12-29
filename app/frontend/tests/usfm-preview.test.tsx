import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it } from "bun:test";
import { fireEvent, render, screen, waitFor } from "./testing-react.ts";
import { UsfmPreview } from "../src/components/usfm-preview/UsfmPreview.js";
import { createStubLanguageClient } from "../src/language-service/stub-client.js";
import type { UsfmLanguageClient } from "../src/language-service/protocol.js";

const MULTI_VERSE = "\\id GEN\n\\c 1\n\\p\n\\v 1 One. \\v 2 Two.";

/** Stub client whose preview records the `versePerLine` option it was given. */
function optionsClient(): UsfmLanguageClient {
  return {
    ...createStubLanguageClient(),
    renderPreview: (_text, options) =>
      Promise.resolve(
        `<article class="usfm-document" data-verse-per-line="${!!options?.versePerLine}"></article>`,
      ),
  };
}

function versePerLineRendered(container: HTMLElement): string | undefined {
  return container.querySelector<HTMLElement>("article.usfm-document")?.dataset.versePerLine;
}

describe("UsfmPreview", () => {
  it("renders publication HTML", async () => {
    const { container } = render(
      <UsfmPreview value={"\\id GEN\n\\c 1\n\\p\n\\v 1 Hello."} />,
    );
    expect(container.querySelector(".usfm-preview-root")).toBeTruthy();
    // Rendering is asynchronous (the language client returns a promise).
    await waitFor(() => {
      expect(container.querySelector("article.usfm-document")).toBeTruthy();
    });
    expect(container.textContent).toContain("Hello");
  });

  it("shows a note's text while pointing at its symbol", async () => {
    // Same markup as the Go renderer (usfm-parser-go/preview/render.go).
    const note = (id: string, body: string) =>
      `<span class="usfm-note usfm-f" data-caller="+"><span class="usfm-note-caller" id="${id}">+</span>` +
      `<span class="usfm-note-body">${body}</span></span>`;
    const html =
      `<article class="usfm-document"><p class="usfm-line"><span class="usfm-txt" id="text">Text</span>` +
      note("first", `<span class="usfm-char usfm-ft">Or &lt;b&gt;sky&lt;/b&gt;</span>`) +
      note("second", `<span class="usfm-char usfm-ft">Second</span>`) +
      note("empty", "") +
      `</p></article>`;
    const client: UsfmLanguageClient = { ...createStubLanguageClient(), renderPreview: () => Promise.resolve(html) };
    const { container } = render(<UsfmPreview value="x" languageClient={client} />);
    const at = async (id: string) =>
      await waitFor(() => {
        const el = container.querySelector(`#${id}`);
        expect(el).toBeTruthy();
        return el!;
      });
    const popup = () => screen.queryByTestId("usfm-note-popup");

    expect(popup()).toBeNull();
    fireEvent.mouseOver(await at("first"));
    expect(popup()!.textContent).toBe("Or <b>sky</b>");
    expect(popup()!.querySelector("b")).toBeNull(); // still escaped

    fireEvent.mouseOver(await at("second"));
    expect(popup()!.textContent).toBe("Second");

    fireEvent.mouseOver(await at("text"));
    expect(popup()).toBeNull();
    fireEvent.mouseOver(await at("empty"));
    expect(popup()).toBeNull();

    fireEvent.mouseOver(await at("first"));
    fireEvent.scroll(container);
    expect(popup()).toBeNull();
  });

  it("renders invalid input without an error banner", async () => {
    const { container } = render(<UsfmPreview value={"\\id GEN\n\\c 1\n\\p\n\\v 1 \\zzz bad"} />);
    await waitFor(() => {
      expect(container.querySelector("article.usfm-document")).toBeTruthy();
    });
    expect(container.querySelector("aside")).toBeNull();
  });

  it("renders without versePerLine by default", async () => {
    const { container } = render(<UsfmPreview value={MULTI_VERSE} languageClient={optionsClient()} />);
    await waitFor(() => {
      expect(versePerLineRendered(container)).toBe("false");
    });
  });

  it("asks the client for one line per verse when versePerLine is true", async () => {
    const { container } = render(
      <UsfmPreview value={MULTI_VERSE} versePerLine languageClient={optionsClient()} />,
    );
    await waitFor(() => {
      expect(versePerLineRendered(container)).toBe("true");
    });
  });

  it("updates the rendered HTML when the versePerLine prop toggles", async () => {
    const client = optionsClient();
    const { container, rerender } = render(
      <UsfmPreview value={MULTI_VERSE} versePerLine={false} languageClient={client} />,
    );
    // Rendering is asynchronous (the language client returns a promise), so
    // each assertion waits for the refreshed HTML to land.
    await waitFor(() => {
      expect(versePerLineRendered(container)).toBe("false");
    });

    rerender(<UsfmPreview value={MULTI_VERSE} versePerLine={true} languageClient={client} />);
    await waitFor(() => {
      expect(versePerLineRendered(container)).toBe("true");
    });

    rerender(<UsfmPreview value={MULTI_VERSE} versePerLine={false} languageClient={client} />);
    await waitFor(() => {
      expect(versePerLineRendered(container)).toBe("false");
    });
  });

  it("debounces preview regeneration when updateDebounceMs is set", async () => {
    const initial = "\\id GEN\n\\c 1\n\\p\n\\v 1 First.";
    const updated = "\\id GEN\n\\c 1\n\\p\n\\v 1 Second.";

    const { container, rerender } = render(
      <UsfmPreview value={initial} updateDebounceMs={50} />,
    );
    await waitFor(() => {
      expect(container.textContent).toContain("First");
    });

    rerender(<UsfmPreview value={updated} updateDebounceMs={50} />);
    expect(container.textContent).toContain("First");

    await waitFor(() => {
      expect(container.textContent).toContain("Second");
    });
  });
});
