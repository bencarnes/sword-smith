/**
 * Application-level model for USFM scripture data: standard book identifier
 * metadata, lightweight text scans (book code, picker header, chapter
 * markers), and file-picker grouping. Parsing, diagnostics and preview
 * rendering live in the Go engine (`usfm-parser-go`).
 */

export { scanUsfmBookCode } from "./book-identifiers/usfm-book-code-scan.js";
export {
  getStandardUsfmBookOrderIndex,
  STANDARD_USFM_BOOK_IDENTIFIERS,
} from "./book-identifiers/standard-book-identifiers.js";
export { scanUsfmPickerHeaderFromText } from "./book-identifiers/usfm-picker-header-scan.js";
export { buildUsfmFilePickerGroups } from "./book-identifiers/usfm-file-picker-model.js";
export type {
  UsfmFilePickerFileInput,
  UsfmFilePickerFile,
  UsfmFilePickerGroups,
} from "./book-identifiers/usfm-file-picker-model.js";
export {
  bookIdMarkerOffsetInUsfm,
  chapterNumberAtOrBeforeSourceOffset,
  listChapterMarkersInUsfm,
} from "./list-chapter-markers-in-usfm.js";
export { findUsfmPlace, findUsfmVerse, usfmPlaceAtOffset } from "./usfm-place.js";
export type { UsfmPlace } from "./usfm-place.js";
export type { ChapterMarkerInBook } from "./list-chapter-markers-in-usfm.js";
