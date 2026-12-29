/**
 * Convert a 0-based line / 0-based column inside `content` to a clamped source offset.
 * Used to translate language-service diagnostic positions and search-match positions
 * into the offsets that `UsfmPane` / `UsfmEditor` use.
 */
export function lineColumnToSourceOffset(content: string, line: number, column: number): number {
  const len = content.length;
  let offset = 0;
  let cur = 0;
  while (cur < line && offset < len) {
    const nl = content.indexOf("\n", offset);
    if (nl < 0) return len;
    offset = nl + 1;
    cur++;
  }
  const lineEndRaw = content.indexOf("\n", offset);
  const lineEnd = lineEndRaw < 0 ? len : lineEndRaw;
  const lineLength = lineEnd - offset;
  return offset + Math.max(0, Math.min(column, lineLength));
}

/**
 * Convert a source offset to a 0-based line / 0-based column inside `content`.
 * Counterpart to {@link lineColumnToSourceOffset}.
 */
export function sourceOffsetToLineColumn(content: string, offset: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(offset, content.length));
  let line = 0;
  let lineStart = 0;
  for (let i = 0; i < clamped; i++) {
    if (content.charCodeAt(i) === 10) {
      line++;
      lineStart = i + 1;
    }
  }
  return { line, column: clamped - lineStart };
}

/**
 * Normalize CRLF / lone CR line breaks to LF — the text CodeMirror actually
 * holds. Offsets computed over raw CRLF file text drift by one per preceding
 * line relative to the editor, so text that feeds editor offsets (tab values,
 * search matches) must be normalized first.
 */
export function normalizeLineEndings(content: string): string {
  return content.indexOf("\r") < 0 ? content : content.replace(/\r\n?/g, "\n");
}

export type LineEnding = "\n" | "\r\n" | "\r";

/**
 * The line ending a file uses, to restore when saving. A file that mixes them
 * gets its most common one; LF wins ties, and is used when there are no line breaks.
 */
export function detectLineEnding(content: string): LineEnding {
  let lf = 0;
  let crlf = 0;
  let cr = 0;
  for (const [lineBreak] of content.matchAll(/\r\n?|\n/g)) {
    if (lineBreak === "\n") lf++;
    else if (lineBreak === "\r\n") crlf++;
    else cr++;
  }
  if (lf >= crlf && lf >= cr) return "\n";
  return crlf >= cr ? "\r\n" : "\r";
}

/** Convert editor text, which uses LF, to `lineEnding`. Undoes {@link normalizeLineEndings}. */
export function applyLineEnding(content: string, lineEnding: LineEnding): string {
  return lineEnding === "\n" ? content : content.replaceAll("\n", lineEnding);
}
