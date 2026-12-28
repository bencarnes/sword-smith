import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it, mock } from "bun:test";
import { render, screen, fireEvent } from "./testing-react.ts";
import { ScrollSyncToggleButton } from "../src/components/usfm-pane/scroll-sync-toggle.js";


describe("ScrollSyncToggleButton", () => {
  it("renders as a switch with icon only (no On/Off text)", () => {
    render(
      <ScrollSyncToggleButton
        scrollSyncEnabled
        hasChapters
        buttonStyle={{}}
        onToggle={() => {}}
      />,
    );
    const sw = screen.getByRole("switch", { name: /scroll sync between editor and preview/i });
    expect(sw.textContent?.trim()).toBe("");
    expect(sw.getAttribute("aria-checked")).toBe("true");
  });

  it("calls onToggle when clicked and chapters exist", () => {
    const onToggle = mock((): void => {});
    render(
      <ScrollSyncToggleButton
        scrollSyncEnabled
        hasChapters
        buttonStyle={{}}
        onToggle={onToggle}
      />,
    );
    fireEvent.click(screen.getByRole("switch", { name: /scroll sync between editor and preview/i }));
    expect(onToggle.mock.calls.length).toBe(1);
  });
});
