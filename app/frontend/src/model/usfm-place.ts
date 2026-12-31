import { scanUsfmBookCode } from "./book-identifiers/usfm-book-code-scan.js";

/** A place in the Bible. What is missing does not apply: a book on its own is the whole book. */
export interface UsfmPlace {
  /** Book code, in upper case. */
  readonly book?: string;
  readonly chapter?: string;
  /** Text, because USFM has verses such as `3a` and `1-2`. */
  readonly verse?: string;
}

/**
 * The place that `offset` is in, going by the last `\id`, `\c` and `\v` that start at or
 * before it. Before the first `\id`, it is the first book.
 */
export function usfmPlaceAtOffset(usfm: string, offset: number): UsfmPlace {
  let place: UsfmPlace = {};
  for (const match of usfm.matchAll(/\\(id|c|v)[ \t]+([^\s\\]+)/g)) {
    if (match.index > offset) break;
    const [, marker, value] = match as unknown as [string, string, string];
    if (marker === "id") place = { book: value.toUpperCase() };
    else if (!place.book) continue; // a chapter means nothing without its book
    else if (marker === "c") place = { book: place.book, chapter: value };
    else if (place.chapter) place = { ...place, verse: value };
  }
  if (place.book) return place;
  const firstBook = scanUsfmBookCode(usfm);
  return firstBook ? { book: firstBook.toUpperCase() } : {};
}

/** The first and last verse of `3`, `3a` or `1-2` as numbers, where 3 includes 3a. */
function verseRange(verse: string): readonly [number, number] | null {
  // Bridges in right-to-left text can have direction marks around the hyphen.
  const match = /^(\d+)([a-z]?)(?:[-\u2010-\u2013](\d+)([a-z]?))?$/i.exec(verse.replace(/[\u200E\u200F]/g, ""));
  if (!match) return null;
  const [, first, firstPart, last = first, lastPart = firstPart] = match as unknown as string[];
  const part = (letter: string) => letter.toLowerCase().charCodeAt(0) - 96;
  return [
    Number(first) * 100 + (firstPart ? part(firstPart) : 0),
    Number(last) * 100 + (lastPart ? part(lastPart) : 99),
  ];
}

/**
 * Find where a place starts in the text of its book. A verse is also found inside a bridge such
 * as `\v 1-2`, or as a part such as `\v 3a`. Otherwise tells what is missing.
 */
export function findUsfmPlace(
  usfm: string,
  { chapter, verse }: UsfmPlace,
): { readonly offset: number } | { readonly missing: "chapter" | "verse" } {
  if (chapter == null) return { offset: 0 };
  const wanted = verse == null ? null : verseRange(verse);
  let books = 0;
  let inChapter = false;
  let foundChapter = false;
  let overlapping: number | null = null;
  for (const match of usfm.matchAll(/\\(id|c|v)[ \t]+([^\s\\]+)/g)) {
    const [, marker, value] = match as unknown as [string, string, string];
    if (marker === "id") {
      if (++books > 1) break; // only the first book of a file counts
    } else if (marker === "c") {
      inChapter = value === chapter;
      if (!inChapter) continue;
      if (verse == null) return { offset: match.index };
      foundChapter = true;
    } else if (inChapter) {
      if (value === verse) return { offset: match.index };
      const range = wanted && overlapping == null ? verseRange(value) : null;
      if (wanted && range && range[0] <= wanted[1] && wanted[0] <= range[1]) overlapping = match.index;
    }
  }
  if (overlapping != null) return { offset: overlapping };
  return { missing: foundChapter ? "verse" : "chapter" };
}

/**
 * Find the text of a verse: from after its `\\v` and number to the next verse or chapter. If the
 * file has the verse in parts, such as `\\v 3a` and `\\v 3b`, it covers all of them.
 */
export function findUsfmVerse(
  usfm: string,
  place: UsfmPlace,
): { readonly from: number; readonly to: number } | { readonly missing: "chapter" | "verse" } {
  const start = findUsfmPlace(usfm, place);
  if ("missing" in start) return start;
  const wanted = verseRange(place.verse ?? "");
  let from: number | null = null;
  let exact = false;
  for (const match of usfm.slice(start.offset).matchAll(/\\(id|c|v)[ \t]+([^\s\\]+)/g)) {
    const [whole, marker, value] = match as unknown as [string, string, string];
    if (from == null) {
      from = start.offset + match.index + whole.length;
      exact = value === place.verse;
      continue;
    }
    const range = marker === "v" && !exact && wanted ? verseRange(value) : null;
    if (range && wanted && range[0] <= wanted[1] && wanted[0] <= range[1]) continue;
    return { from, to: start.offset + match.index };
  }
  return { from: from ?? start.offset, to: usfm.length };
}
