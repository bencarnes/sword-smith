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
