import { panelButtonClass } from "../companion-file/CompanionFilePanel.js";
import { diffWords } from "./fix-text.js";
import { findingLevel, type Finding } from "./review-model.js";

/**
 * What to do with a fix: look for its text, step through the places when there are several, and
 * apply it to the shown place or to all.
 */
export type FixAction = "start" | "previous" | "next" | "here" | "all";

export type FixStatus =
  | { readonly kind: "message"; readonly text: string; readonly applied: boolean }
  /** The text occurs several times, and the one at `index` is selected in the editor. */
  | { readonly kind: "choosing"; readonly index: number; readonly count: number; readonly note?: string };

export interface FixSectionProps {
  readonly finding: Finding;
  readonly onChange: (change: (finding: Finding) => Finding) => void;
  /** The text selected in the active editor, if it is within the verse of the finding. */
  readonly selectedText: () => string;
  readonly status: FixStatus | null;
  /** `null` when the review is from another folder than the open one. */
  readonly onAction: ((action: FixAction) => void) | null;
}

const labelClass = "flex min-w-0 flex-col gap-1 text-xs text-gray-600 dark:text-gray-400";
const noteClass = "text-xs text-gray-600 dark:text-gray-400";
const textClass =
  "min-w-0 resize-y rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100";

/** The change that a finding proposes. Only one about a verse can be edited and applied. */
export function FixSection({ finding, onChange, selectedText, status, onAction }: FixSectionProps) {
  const { fix } = finding;
  const isVerse = findingLevel(finding) === "verse";

  if (!fix) {
    if (!isVerse) return null;
    return (
      <button
        type="button"
        className={`${panelButtonClass} self-start`}
        title="Propose a change to the text. Select the text to change in the editor first."
        onClick={() => {
          const current = selectedText();
          onChange((f) => ({ ...f, fix: { current, proposed: current } }));
        }}
        data-testid="fix-add"
      >
        Add fix
      </button>
    );
  }

  const removeButton = (
    <button
      type="button"
      className={panelButtonClass}
      onClick={() => onChange((f) => ({ ...f, fix: undefined }))}
      data-testid="fix-remove"
    >
      Remove fix
    </button>
  );
  const diff =
    fix.current !== "" && fix.current !== fix.proposed ? (
      <p className="whitespace-pre-wrap break-words text-sm" data-testid="fix-diff">
        {diffWords(fix.current, fix.proposed).map((part, i) =>
          part.kind === "removed" ? (
            <del key={i} className="bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200">
              {part.text}
            </del>
          ) : part.kind === "added" ? (
            <ins key={i} className="bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200">
              {part.text}
            </ins>
          ) : (
            <span key={i}>{part.text}</span>
          ),
        )}
      </p>
    ) : null;

  if (!isVerse) {
    return (
      <section className="flex flex-col gap-2" aria-label="Fix" data-testid="finding-fix">
        <h3 className={noteClass}>Fix</h3>
        {diff}
        <p className={noteClass}>Only a finding about a verse can have its fix changed or applied.</p>
        <div>{removeButton}</div>
      </section>
    );
  }

  const problem =
    fix.current === ""
      ? "Enter the current text. Without it, the fix is not saved."
      : fix.current === fix.proposed
        ? "The proposed text is still the same as the current text."
        : !onAction
          ? "This review is from another folder than the open one, so its fixes cannot be applied."
          : null;

  return (
    <section className="flex flex-col gap-2" aria-label="Fix" data-testid="finding-fix">
      <label className={labelClass}>
        Current text
        <textarea
          className={textClass}
          rows={2}
          spellCheck={false}
          value={fix.current}
          onChange={(e) => {
            const current = e.target.value;
            onChange((f) => (f.fix ? { ...f, fix: { ...f.fix, current } } : f));
          }}
        />
      </label>
      <label className={labelClass}>
        Proposed text
        <textarea
          className={textClass}
          rows={2}
          value={fix.proposed}
          placeholder="Empty: remove the text"
          onChange={(e) => {
            const proposed = e.target.value;
            onChange((f) => (f.fix ? { ...f, fix: { ...f.fix, proposed } } : f));
          }}
        />
      </label>
      {diff}
      {problem ? <p className={noteClass}>{problem}</p> : null}

      {status && !problem ? (
        <div role="status" className="flex flex-col gap-2 text-sm" data-testid="fix-status">
          {status.kind === "message" ? (
            <p>{status.text}</p>
          ) : (
            <>
              <p>
                {status.note ? `${status.note} ` : null}
                Place {status.index + 1} of {status.count} is selected in the editor.
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={panelButtonClass} onClick={() => onAction?.("previous")}>
                  Previous
                </button>
                <button type="button" className={panelButtonClass} onClick={() => onAction?.("next")}>
                  Next
                </button>
                <button type="button" className={panelButtonClass} onClick={() => onAction?.("here")}>
                  Apply here
                </button>
                <button type="button" className={panelButtonClass} onClick={() => onAction?.("all")}>
                  Apply to all
                </button>
              </div>
            </>
          )}
          {status.kind === "message" && status.applied && !finding.resolved ? (
            <button
              type="button"
              className={`${panelButtonClass} self-start`}
              onClick={() => onChange((f) => ({ ...f, resolved: true }))}
              data-testid="fix-resolve"
            >
              Mark finding as resolved
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={panelButtonClass}
          disabled={problem != null}
          onClick={() => onAction?.("start")}
          data-testid="fix-apply"
        >
          Apply fix
        </button>
        {removeButton}
      </div>
    </section>
  );
}
