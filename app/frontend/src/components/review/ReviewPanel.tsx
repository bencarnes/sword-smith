import { useId, useState } from "react";
import { STANDARD_USFM_BOOK_IDENTIFIERS, type UsfmPlace } from "../../model/index.js";
import {
  CompanionFilePanel,
  panelButtonClass,
  type CompanionFileActions,
  type CompanionFileInfo,
} from "../companion-file/CompanionFilePanel.js";
import { useSettings } from "../settings-pane/settings-context.js";
import {
  commentDateLabel,
  findingLevel,
  newComment,
  placeLabel,
  usedTypes,
  withLevel,
  type Finding,
  type FindingLevel,
  type Review,
  type ReviewComment,
} from "./review-model.js";

export interface ReviewPanelProps extends CompanionFileActions {
  /** `null` when no review is loaded. */
  readonly file: CompanionFileInfo | null;
  readonly dirty: boolean;
  readonly folderFiles: readonly { readonly id: string; readonly name: string }[];
  readonly review: Review;
  /** The finding to show in detail. */
  readonly selected: Finding | null;
  /** The place of the cursor in the active editor. */
  readonly currentPlace: () => UsfmPlace;
  /** Add a finding with this comment, which is still empty. */
  readonly onAddFinding: (comment: ReviewComment) => void;
  readonly onChangeFinding: (id: string, change: (finding: Finding) => Finding) => void;
  readonly onRemoveFinding: (id: string) => void;
  readonly onExportSchema: () => void;
}

const LEVELS: readonly { readonly level: FindingLevel; readonly label: string }[] = [
  { level: "bible", label: "Whole Bible" },
  { level: "book", label: "Book" },
  { level: "chapter", label: "Chapter" },
  { level: "verse", label: "Verse" },
];

const fieldClass =
  "min-w-0 rounded border border-gray-300 bg-white px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800";
const labelClass = "flex min-w-0 flex-col gap-1 text-xs text-gray-600 dark:text-gray-400";

/** Sidebar panel with the review file and the details of the selected finding. */
export function ReviewPanel({
  review,
  selected,
  currentPlace,
  onAddFinding,
  onChangeFinding,
  onRemoveFinding,
  onExportSchema,
  ...fileProps
}: ReviewPanelProps) {
  const { reviewerName } = useSettings().settings;

  return (
    <CompanionFilePanel
      {...fileProps}
      testId="review"
      noneText="No review is loaded."
      folderListLabel="Reviews in this folder:"
      headerAction={
        <button
          type="button"
          className={panelButtonClass}
          onClick={() => onAddFinding(newComment(reviewerName))}
          data-testid="review-add-finding"
        >
          Add finding
        </button>
      }
      extraAction={
        <button
          type="button"
          className={panelButtonClass}
          title="Save a JSON Schema that explains the format of review files, for writing them by hand or with other tools"
          onClick={onExportSchema}
          data-testid="review-export-schema"
        >
          Export schema…
        </button>
      }
    >
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {selected ? (
          <FindingDetails
            key={selected.id}
            finding={selected}
            types={[...usedTypes(review).values()].filter((t) => t != null)}
            currentPlace={currentPlace}
            reviewerName={reviewerName}
            onChange={(change) => onChangeFinding(selected.id, change)}
            onRemove={() => onRemoveFinding(selected.id)}
          />
        ) : (
          <p className="text-sm text-gray-600 dark:text-gray-400">
            {review.findings.length === 0
              ? "This review has no findings. A new finding starts at the verse where the cursor is."
              : "Click a finding in the bottom panel to see its details."}
          </p>
        )}
      </div>
    </CompanionFilePanel>
  );
}

function FindingDetails({
  finding,
  types,
  currentPlace,
  reviewerName,
  onChange,
  onRemove,
}: {
  readonly finding: Finding;
  readonly types: readonly string[];
  readonly currentPlace: () => UsfmPlace;
  readonly reviewerName: string | undefined;
  readonly onChange: (change: (finding: Finding) => Finding) => void;
  readonly onRemove: () => void;
}) {
  const typeListId = useId();
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const { book, chapter, verse, fix } = finding;
  const level = findingLevel(finding);
  const commentCount = finding.comments.filter((c) => c.text.trim() !== "").length;
  const books = STANDARD_USFM_BOOK_IDENTIFIERS.map((b) => b.code);

  const setComment = (index: number, text: string) =>
    onChange((f) => ({ ...f, comments: f.comments.map((c, i) => (i === index ? { ...c, text } : c)) }));

  return (
    <div className="flex flex-col gap-3" data-testid="finding-details">
      <h2 className="text-sm font-semibold">{placeLabel(finding)}</h2>

      <label className={labelClass}>
        About
        <select
          className={fieldClass}
          value={level}
          onChange={(e) => {
            const next = e.target.value as FindingLevel;
            const suggestion = currentPlace();
            onChange((f) => withLevel(f, next, suggestion));
          }}
        >
          {LEVELS.map(({ level: value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      {book != null ? (
        <div className="grid grid-cols-3 gap-2">
          <label className={labelClass}>
            Book
            <select
              className={fieldClass}
              value={book}
              onChange={(e) => onChange((f) => ({ ...f, book: e.target.value }))}
            >
              {(books.includes(book) ? books : [book, ...books]).map((code) => (
                <option key={code}>{code}</option>
              ))}
            </select>
          </label>
          {chapter != null ? (
            <label className={labelClass}>
              Chapter
              <TextField
                value={chapter}
                required
                onChange={(text) => onChange((f) => ({ ...f, chapter: text }))}
              />
            </label>
          ) : null}
          {verse != null ? (
            <label className={labelClass}>
              Verse
              <TextField value={verse} required onChange={(text) => onChange((f) => ({ ...f, verse: text }))} />
            </label>
          ) : null}
        </div>
      ) : null}

      <label className={labelClass}>
        Type
        <TextField
          value={finding.type ?? ""}
          list={typeListId}
          onChange={(text) => onChange((f) => ({ ...f, type: text || undefined }))}
        />
        <datalist id={typeListId}>
          {types.map((type) => (
            <option key={type} value={type} />
          ))}
        </datalist>
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={finding.resolved}
          onChange={(e) => {
            const resolved = e.target.checked;
            onChange((f) => ({ ...f, resolved }));
          }}
        />
        Resolved
      </label>

      <div className="flex flex-col gap-2">
        <h3 className="text-xs text-gray-600 dark:text-gray-400">Comments</h3>
        {finding.comments.map((comment, index) => (
          <div key={index} className="flex flex-col gap-1">
            {comment.author || comment.date ? (
              <p className="break-words text-xs text-gray-600 dark:text-gray-400" title={comment.date}>
                {[comment.author, comment.date && commentDateLabel(comment.date)].filter(Boolean).join(", ")}
              </p>
            ) : null}
            <textarea
              className={`${fieldClass} resize-y`}
              rows={3}
              value={comment.text}
              aria-label={`Comment ${index + 1}`}
              // Only a comment that was just added is empty.
              autoFocus={comment.text === ""}
              onChange={(e) => setComment(index, e.target.value)}
            />
            <button
              type="button"
              className={`${panelButtonClass} self-end`}
              aria-label={`Remove comment ${index + 1}`}
              onClick={() => onChange((f) => ({ ...f, comments: f.comments.filter((_, i) => i !== index) }))}
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className={`${panelButtonClass} self-start`}
          onClick={() => {
            const comment = newComment(reviewerName);
            onChange((f) => ({ ...f, comments: [...f.comments, comment] }));
          }}
        >
          Add comment
        </button>
        {reviewerName?.trim() ? null : (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            To put your name on new comments, enter it in the settings.
          </p>
        )}
      </div>

      {fix ? (
        <dl className="flex flex-col gap-1 text-sm" data-testid="finding-fix">
          <dt className="text-xs text-gray-600 dark:text-gray-400">Current text</dt>
          <dd className="whitespace-pre-wrap break-words">{fix.current}</dd>
          <dt className="text-xs text-gray-600 dark:text-gray-400">Proposed text</dt>
          <dd className="whitespace-pre-wrap break-words">{fix.proposed || <em>Remove the text</em>}</dd>
        </dl>
      ) : null}

      {confirmingRemove ? (
        <div role="alert" className="flex flex-col gap-2 text-sm">
          <p>
            Remove this finding and its {commentCount === 1 ? "comment" : `${commentCount} comments`}?
          </p>
          <div className="flex gap-2">
            <button type="button" className={panelButtonClass} onClick={onRemove} data-testid="finding-remove-confirm">
              Remove
            </button>
            <button type="button" className={panelButtonClass} autoFocus onClick={() => setConfirmingRemove(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={`${panelButtonClass} self-start`}
          onClick={() => (commentCount > 0 ? setConfirmingRemove(true) : onRemove())}
          data-testid="finding-remove"
        >
          Remove finding
        </button>
      )}
    </div>
  );
}

/**
 * One-line text. Reports it without spaces around it. While a required one is empty or has
 * spaces inside, nothing is reported, and leaving the field brings back the last good text.
 */
function TextField({
  value,
  required = false,
  list,
  onChange,
}: {
  readonly value: string;
  readonly required?: boolean;
  readonly list?: string;
  readonly onChange: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className={fieldClass}
      value={draft ?? value}
      list={list}
      spellCheck={false}
      autoComplete="off"
      onChange={(e) => {
        setDraft(e.target.value);
        const text = e.target.value.trim();
        if (!required || /^\S+$/.test(text)) onChange(text);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}
