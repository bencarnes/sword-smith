import { useCallback, useState } from "react";
import type { UsfmPlace } from "../../model/index.js";
import {
  EMPTY_REVIEW,
  newFinding,
  NO_FILTER,
  parseReview,
  removeFinding,
  serializeReview,
  updateFinding,
  type Finding,
  type FindingFilter,
  type Review,
  type ReviewComment,
} from "../review/review-model.js";
import { useCompanionFile, type CompanionFormat, type UseCompanionFileOptions } from "./use-companion-file.js";

const REVIEW_FORMAT: CompanionFormat<Review> = {
  kind: "review",
  newName: "the new review",
  empty: EMPTY_REVIEW,
  parse: parseReview,
  serialize: serializeReview,
};

interface ReviewView {
  /** The review it belongs to: another review starts without a selection or filter. */
  readonly reviewId: number | null;
  readonly selectedId: string | null;
  readonly filter: FindingFilter;
}

/** The shell's review, and what the panels show of it. */
export function useReview(options: Omit<UseCompanionFileOptions<Review>, "format">) {
  const file = useCompanionFile({ ...options, format: REVIEW_FORMAT });
  const { edit, value: review } = file;
  const reviewId = file.current?.id ?? null;

  const [storedView, setView] = useState<ReviewView>({ reviewId: null, selectedId: null, filter: NO_FILTER });
  const viewOf = (stored: ReviewView): ReviewView =>
    stored.reviewId === reviewId ? stored : { reviewId, selectedId: null, filter: NO_FILTER };
  const view = viewOf(storedView);
  const selectFinding = (selectedId: string | null) => setView((v) => ({ ...viewOf(v), selectedId }));

  const changeFinding = useCallback(
    (id: string, change: (finding: Finding) => Finding) => edit((r) => updateFinding(r, id, change)),
    [edit],
  );

  return {
    file,
    selected: review.findings.find((f) => f.id === view.selectedId) ?? null,
    filter: view.filter,
    setFilter: (filter: FindingFilter) => setView((v) => ({ ...viewOf(v), filter })),
    selectFinding,
    changeFinding,
    /** Add a finding at `place`, about the text `excerpt` if it is not empty, and select it. */
    addFinding: (place: UsfmPlace, comment: ReviewComment, excerpt: string) => {
      const finding = newFinding(review, place, comment, excerpt);
      edit((r) => ({ ...r, findings: [...r.findings, finding] }));
      selectFinding(finding.id);
    },
    removeFinding: (id: string) => edit((r) => removeFinding(r, id)),
  };
}
