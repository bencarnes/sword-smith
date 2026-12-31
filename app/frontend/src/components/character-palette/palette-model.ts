import { detectLineEnding, type LineEnding } from "../usfm-shell/line-offsets.js";

/**
 * The characters of a palette, in the lines they have in its file. The panel shows them
 * as one list, and an index means the position in that list; the lines are only kept so
 * that saving does not undo a layout made by hand.
 */
export interface PaletteText {
  readonly lines: readonly (readonly string[])[];
  readonly lineEnding: LineEnding;
}

export const EMPTY_PALETTE_TEXT: PaletteText = { lines: [[]], lineEnding: "\n" };

/**
 * Whatever stands between whitespace is one character for the user, even if it is several
 * in Unicode, such as a letter with a combining accent. A byte order mark is whitespace here.
 */
export function splitCharacters(text: string): string[] {
  return text.split(/\s+/u).filter((c) => c !== "");
}

export function parsePalette(content: string): PaletteText {
  return {
    lines: content.split(/\r\n|\r|\n/).map(splitCharacters),
    lineEnding: detectLineEnding(content),
  };
}

export function serializePalette({ lines, lineEnding }: PaletteText): string {
  return lines.map((line) => line.join(" ")).join(lineEnding);
}

export function paletteCharacters(palette: PaletteText): string[] {
  return palette.lines.flat();
}

/** Add the characters in `text` to the end, leaving out those already in the palette. */
export function addCharacters(palette: PaletteText, text: string): PaletteText {
  const present = new Set(paletteCharacters(palette));
  const added = [...new Set(splitCharacters(text))].filter((c) => !present.has(c));
  if (added.length === 0) return palette;
  // Files usually end with a line break, so the last line is often an empty one.
  let last = palette.lines.length - 1;
  while (last > 0 && palette.lines[last]!.length === 0) last--;
  return { ...palette, lines: palette.lines.map((line, i) => (i === last ? [...line, ...added] : line)) };
}

function locate(palette: PaletteText, index: number): { line: number; column: number } | null {
  let column = index;
  for (const [line, characters] of palette.lines.entries()) {
    if (column >= 0 && column < characters.length) return { line, column };
    column -= characters.length;
  }
  return null;
}

export function removeCharacter(palette: PaletteText, index: number): PaletteText {
  const at = locate(palette, index);
  if (!at) return palette;
  const lines = palette.lines.map((line, i) => 
    i === at.line ? line.filter((_, column) => column !== at.column) : line,
  );
  // Do not leave a blank line behind.
  if (lines[at.line]!.length === 0 && lines.length > 1) lines.splice(at.line, 1);
  return { ...palette, lines };
}

/** Move a character so that it ends up at index `to`, in the line of the character that was there. */
export function moveCharacter(palette: PaletteText, from: number, to: number): PaletteText {
  const source = locate(palette, from);
  const target = locate(palette, to);
  if (!source || !target || from === to) return palette;
  const character = palette.lines[source.line]![source.column]!;
  const lines = palette.lines.map((line) => [...line]);
  // Moving forward puts it after the target, whose own index goes down by one.
  const insertAt = to > from ? target.column + 1 : target.column;
  if (source.line === target.line) {
    lines[source.line]!.splice(source.column, 1);
    lines[source.line]!.splice(target.column, 0, character);
    return { ...palette, lines };
  }
  lines[target.line]!.splice(insertAt, 0, character);
  lines[source.line]!.splice(source.column, 1);
  return { ...palette, lines: lines.filter((line, i) => i !== source.line || line.length > 0) };
}

/** Unicode codes, such as "U+0065 U+0301". */
export function characterCodes(character: string): string {
  return Array.from(
    character,
    (c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
  ).join(" ");
}

const INVISIBLE_LABELS: Readonly<Record<string, string>> = {
  "\u00AD": "SHY",
  "\u034F": "CGJ",
  "\u200B": "ZWSP",
  "\u200C": "ZWNJ",
  "\u200D": "ZWJ",
  "\u200E": "LRM",
  "\u200F": "RLM",
  "\u2060": "WJ",
};

/** What to show on a character's button, so that it can be seen. */
export function characterLabel(character: string): { readonly text: string; readonly invisible: boolean } {
  if (/^[\p{Default_Ignorable_Code_Point}\p{Cc}]+$/u.test(character)) {
    return { text: INVISIBLE_LABELS[character] ?? characterCodes(character).replaceAll("U+", ""), invisible: true };
  }
  // A combining mark needs something to sit on.
  return { text: /^\p{M}/u.test(character) ? `\u25CC${character}` : character, invisible: false };
}
