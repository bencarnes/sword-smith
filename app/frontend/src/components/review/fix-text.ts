/** Working out what a fix changes. No state, and nothing about files or editors. */

export interface TextRange {
  readonly from: number;
  readonly to: number;
}

function occurrences(text: string, wanted: string, { from, to }: TextRange): TextRange[] {
  const found: TextRange[] = [];
  if (wanted === "") return found;
  for (let at = text.indexOf(wanted, from); at >= 0 && at + wanted.length <= to; ) {
    found.push({ from: at, to: at + wanted.length });
    at = text.indexOf(wanted, at + wanted.length);
  }
  return found;
}

/**
 * Where the current text of a fix occurs within `range`, matched exactly. Leaves out places that
 * already have the proposed text, which matters when that includes the current text: "Spirit"
 * must not be replaced again in "Holy Spirit".
 */
export function findFixPlaces(
  text: string,
  range: TextRange,
  fix: { readonly current: string; readonly proposed: string },
): { readonly places: readonly TextRange[]; readonly alreadyApplied: boolean } {
  const applied = occurrences(text, fix.proposed, range);
  const places = occurrences(text, fix.current, range).filter(
    (place) => !applied.some((done) => done.from <= place.from && place.to <= done.to),
  );
  return { places, alreadyApplied: applied.length > 0 };
}

export interface DiffPart {
  readonly kind: "same" | "removed" | "added";
  readonly text: string;
}

/** Above this, comparing takes too long, and nobody would read the result word by word. */
const MAX_COMPARISONS = 1_000_000;

/** The differences between two texts, by whole words. */
export function diffWords(before: string, after: string): readonly DiffPart[] {
  const words = (text: string) => text.match(/\s+|[\p{L}\p{M}\p{N}]+|[^]/gu) ?? [];
  const a = words(before);
  const b = words(after);
  const parts: { kind: DiffPart["kind"]; text: string }[] = [];
  const add = (kind: DiffPart["kind"], text: string) => {
    if (text === "") return;
    const last = parts.at(-1);
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  };
  if (a.length * b.length > MAX_COMPARISONS) {
    add("removed", before);
    add("added", after);
    return parts;
  }

  // common[i][j]: how many words a from i and b from j have in common, in order.
  const common = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i]![j] =
        a[i] === b[j] ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      add("same", a[i++]!);
      j++;
    } else if (i < a.length && (j === b.length || common[i + 1]![j]! >= common[i]![j + 1]!)) {
      add("removed", a[i++]!);
    } else {
      add("added", b[j++]!);
    }
  }
  return parts;
}
