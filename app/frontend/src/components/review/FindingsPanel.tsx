import { panelButtonClass } from "../companion-file/CompanionFilePanel.js";
import {
  isFiltering,
  listFindings,
  NO_FILTER,
  placeLabel,
  typeKey,
  usedTypes,
  type FindingFilter,
  type Review,
} from "./review-model.js";

export interface FindingsPanelProps {
  /** `null` when no review is loaded. */
  readonly review: Review | null;
  readonly filter: FindingFilter;
  readonly onFilterChange: (filter: FindingFilter) => void;
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  /** Why the last click on a finding did not go to its place. */
  readonly problem: string | null;
  /** Set when the review is from another folder than the open one, so clicks can't go to the text. */
  readonly onOpenReviewFolder: (() => void) | null;
  readonly onResolvedChange: (id: string, resolved: boolean) => void;
}

const noticeClass =
  "flex shrink-0 flex-wrap items-center gap-2 border-b border-amber-300 bg-amber-50 px-3 py-1 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200";

/** Bottom panel that lists the findings of the review. */
export function FindingsPanel({
  review,
  filter,
  onFilterChange,
  selectedId,
  onSelect,
  problem,
  onOpenReviewFolder,
  onResolvedChange,
}: FindingsPanelProps) {
  if (!review) {
    return <Message>No review is loaded. Load or start one in the Review panel in the sidebar.</Message>;
  }
  if (review.findings.length === 0) return <Message>This review has no findings.</Message>;

  const shown = listFindings(review, filter);
  const hidden = review.findings.length - shown.length;
  const types = usedTypes(review);
  const toggleType = (key: string) => {
    const others = filter.types.filter((t) => t !== key && types.has(t));
    onFilterChange({ ...filter, types: filter.types.includes(key) ? others : [...others, key] });
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="findings-panel">
      <div className="flex max-h-16 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 overflow-y-auto border-b border-gray-200 bg-gray-50 px-3 py-1 text-xs text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={filter.showResolved}
            onChange={(e) => onFilterChange({ ...filter, showResolved: e.target.checked })}
          />
          Show resolved
        </label>
        {types.size > 1 ? (
          <div role="group" aria-label="Show only these types" className="flex flex-wrap items-center gap-1">
            {[...types].map(([key, type]) => {
              const pressed = filter.types.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={pressed}
                  title={`Show only findings ${type ? `of type ${type}` : "with no type"}, and other types you choose`}
                  onClick={() => toggleType(key)}
                  className={`max-w-[12rem] truncate rounded-full border px-2 py-0.5 ${
                    pressed
                      ? "border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/50"
                      : "border-gray-300 hover:bg-gray-100 dark:border-gray-600 dark:hover:bg-gray-700"
                  }`}
                >
                  {type ?? <em>No type</em>}
                </button>
              );
            })}
          </div>
        ) : null}
        <span className="ml-auto" data-testid="findings-hidden">
          {hidden > 0 ? `${hidden} of ${review.findings.length} hidden by the filters` : null}
        </span>
        {isFiltering(review, filter) ? (
          <button
            type="button"
            className={panelButtonClass}
            onClick={() => onFilterChange(NO_FILTER)}
            data-testid="findings-clear-filters"
          >
            Clear filters
          </button>
        ) : null}
      </div>
      {onOpenReviewFolder ? (
        <div className={noticeClass} data-testid="findings-other-folder">
          <span>
            This review is from another folder than the open one, so clicking a finding does not go to its place in
            the text.
          </span>
          <button type="button" className={panelButtonClass} onClick={onOpenReviewFolder}>
            Open its folder
          </button>
        </div>
      ) : problem ? (
        <div role="status" className={noticeClass} data-testid="findings-problem">
          {problem}
        </div>
      ) : null}
      <ul className="min-h-0 flex-1 overflow-auto py-1" data-testid="findings-list">
        {shown.map((finding) => {
          const place = placeLabel(finding);
          const comment = finding.comments[0]?.text.trim() ?? "";
          return (
            <li
              key={finding.id}
              className={`flex items-center gap-2 px-3 ${
                finding.id === selectedId
                  ? "bg-blue-50 dark:bg-blue-950/50"
                  : "hover:bg-gray-100 dark:hover:bg-gray-800"
              }`}
            >
              <input
                type="checkbox"
                checked={finding.resolved}
                onChange={(e) => onResolvedChange(finding.id, e.target.checked)}
                aria-label={`Resolved: ${place}`}
                title="Resolved"
              />
              <button
                type="button"
                aria-current={finding.id === selectedId || undefined}
                onClick={() => onSelect(finding.id)}
                className={`flex min-w-0 flex-1 items-baseline gap-2 py-1 text-left text-sm ${
                  finding.resolved ? "text-gray-500 dark:text-gray-400" : "text-gray-800 dark:text-gray-200"
                }`}
              >
                <span className="min-w-[5.5rem] shrink-0 font-mono text-xs">{place}</span>
                {typeKey(finding.type) ? (
                  <span className="max-w-[12rem] shrink-0 truncate rounded-full border border-gray-300 px-2 text-xs dark:border-gray-600">
                    {finding.type}
                  </span>
                ) : null}
                <span className="min-w-0 truncate">{comment || <em>No comment</em>}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Message({ children }: { readonly children: string }) {
  return (
    <div className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400" data-testid="findings-panel">
      {children}
    </div>
  );
}
