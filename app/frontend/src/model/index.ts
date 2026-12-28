/**
 * Application-level model for USFM scripture data: standard book identifier
 * metadata, lightweight text scans (book code, picker header, chapter
 * markers), and file-picker grouping. Parsing, diagnostics and preview
 * rendering live in the Go engine (`usfm-parser-go`).
 */

export { scanUsfmBookCode } from "./book-identifiers/usfm-book-code-scan.js";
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
export type { ChapterMarkerInBook } from "./list-chapter-markers-in-usfm.js";
