import { registerDomTestHooks } from "./dom-test-hooks.ts";

registerDomTestHooks();
import { describe, expect, it, mock } from "bun:test";
import { cleanup, fireEvent, render, screen } from "./testing-react.ts";
import { UnsavedChangesDialog } from "../src/components/usfm-shell/unsaved-changes-dialog.js";

describe("UnsavedChangesDialog", () => {
  it("offers save, discard, and cancel actions", () => {
    const onSave = mock(() => {});
    const onDiscard = mock(() => {});
    const onCancel = mock(() => {});
    render(
      <UnsavedChangesDialog
        fileName="GEN.usfm"
        onSave={onSave}
        onDiscard={onDiscard}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByText(/GEN\.usfm/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("unsaved-changes-save"));
    expect(onSave.mock.calls.length).toBe(1);

    cleanup();
    render(
      <UnsavedChangesDialog
        fileName="GEN.usfm"
        onSave={onSave}
        onDiscard={onDiscard}
        onCancel={onCancel}
      />,
    );
    fireEvent.click(screen.getByTestId("unsaved-changes-discard"));
    expect(onDiscard.mock.calls.length).toBe(1);

    cleanup();
    render(
      <UnsavedChangesDialog
        fileName="GEN.usfm"
        onSave={onSave}
        onDiscard={onDiscard}
        onCancel={onCancel}
      />,
    );
    fireEvent.click(screen.getByTestId("unsaved-changes-cancel"));
    expect(onCancel.mock.calls.length).toBe(1);
  });
});
