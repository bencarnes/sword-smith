import { useEffect, useRef, useState } from "react";
import { findUsfmVerse } from "../../model/index.js";
import type { FixAction, FixStatus } from "../review/FixSection.js";
import { findFixPlaces, type TextRange } from "../review/fix-text.js";
import { placeLabel, type Finding } from "../review/review-model.js";
import type { UsfmPaneEditorCursor } from "../usfm-pane/UsfmPane.js";
import { normalizeLineEndings } from "./line-offsets.js";

export interface FixEditor {
  readonly fileId: string;
  readonly cursor: UsfmPaneEditorCursor;
  /** The text as it is in the editor now. */
  readonly getText: () => string;
  readonly select: (range: TextRange) => void;
}

export interface UseFixesOptions {
  readonly findings: readonly Finding[];
  /** The active tab, if it shows an editor. */
  readonly editor: FixEditor | null;
  /** Show the place of a finding in an editor, opening its file if needed. */
  readonly goTo: (finding: Finding) => Promise<{ readonly fileId: string } | { readonly problem: string }>;
}

interface StoredStatus {
  readonly key: string;
  readonly status: FixStatus;
  /** Where the text was when it was last looked for. */
  readonly places: readonly TextRange[];
  readonly appliedCount: number;
}

interface PendingAction {
  readonly action: FixAction;
  readonly findingId: string;
  readonly key: string;
  readonly fileId: string;
  readonly since: number;
}

/** An action that still waits for its editor after this long is dropped, so it can't surprise. */
const EDITOR_WAIT_MS = 5000;

/** Changes when the finding is about something else, so that an old status is not shown for it. */
function keyOf(finding: Finding): string {
  return JSON.stringify([finding.id, placeLabel(finding), finding.fix?.current, finding.fix?.proposed]);
}

const samePlaces = (a: readonly TextRange[], b: readonly TextRange[]) =>
  a.length === b.length && a.every((place, i) => place.from === b[i]!.from);

/**
 * Applies the fixes of a review. Everything goes through an open editor, never straight to the
 * file, so that the user can undo it and decides when to save.
 */
export function useFixes({ findings, editor, goTo }: UseFixesOptions) {
  const [stored, setStored] = useState<StoredStatus | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const runRef = useRef(0);

  const run = async (action: FixAction, finding: Finding) => {
    const thisRun = ++runRef.current;
    const key = keyOf(finding);
    const shown = await goTo(finding);
    if (thisRun !== runRef.current) return;
    if ("problem" in shown) {
      setStored({
        key,
        places: [],
        appliedCount: 0,
        status: { kind: "message", text: shown.problem, applied: false },
      });
      return;
    }
    // The editor may only appear after the next render.
    setPending({ action, findingId: finding.id, key, fileId: shown.fileId, since: Date.now() });
  };

  const perform = ({ action, key }: PendingAction, finding: Finding, { cursor, getText, select }: FixEditor) => {
    if (!finding.fix) return;
    const fix = {
      current: normalizeLineEndings(finding.fix.current),
      proposed: normalizeLineEndings(finding.fix.proposed),
    };
    const look = () => {
      const text = getText();
      const verse = findUsfmVerse(text, finding);
      return "missing" in verse ? { places: [], alreadyApplied: false } : findFixPlaces(text, verse, fix);
    };
    const before = stored?.key === key && stored.status.kind === "choosing" ? stored : null;
    const index = before?.status.kind === "choosing" ? before.status.index : 0;
    let appliedCount = action === "start" ? 0 : (before?.appliedCount ?? 0);

    const finish = (text: string, applied: boolean) =>
      setStored({ key, places: [], appliedCount, status: { kind: "message", text, applied } });
    const choose = (places: readonly TextRange[], wanted: number, note?: string) => {
      const next = (wanted + places.length) % places.length;
      setStored({ key, places, appliedCount, status: { kind: "choosing", index: next, count: places.length, note } });
      select(places[next]!);
    };
    const apply = (places: readonly TextRange[]) => {
      cursor.replaceRanges(places, fix.proposed);
      appliedCount += places.length;
      const { from } = places[0]!;
      select({ from, to: from + fix.proposed.length });
    };
    const finishApplied = () =>
      finish(appliedCount === 1 ? "The fix is applied." : `The fix is applied in ${appliedCount} places.`, true);

    const { places, alreadyApplied } = look();
    if (places.length === 0) {
      const place = placeLabel(finding);
      finish(
        alreadyApplied
          ? `The current text was not found in ${place}, but the proposed text is already there.`
          : `The current text was not found in ${place}. The verse may have changed since the review.`,
        false,
      );
    } else if (action === "all" || (action === "start" && places.length === 1)) {
      apply(places);
      finishApplied();
    } else if (action === "start" || !before) {
      choose(places, 0);
    } else if (!samePlaces(places, before.places)) {
      choose(places, Math.min(index, places.length - 1), "The text has changed, so check the place again.");
    } else if (action === "here") {
      apply([places[index]!]);
      const rest = look().places;
      if (rest.length === 0) finishApplied();
      else choose(rest, index < rest.length ? index : 0, "Applied.");
    } else {
      choose(places, index + (action === "next" ? 1 : -1));
    }
  };

  useEffect(() => {
    if (!pending) return;
    if (!editor || editor.fileId !== pending.fileId) return;
    setPending(null);
    const finding = findings.find((f) => f.id === pending.findingId);
    if (!finding || keyOf(finding) !== pending.key || Date.now() - pending.since > EDITOR_WAIT_MS) return;
    perform(pending, finding, editor);
  });

  return {
    run,
    statusOf: (finding: Finding): FixStatus | null => (stored?.key === keyOf(finding) ? stored.status : null),
  };
}
