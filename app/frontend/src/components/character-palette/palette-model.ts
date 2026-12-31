/**
 * The characters of a palette, in order. One entry can be several characters in Unicode,
 * such as a letter with a combining accent.
 */
export type PaletteCharacters = readonly string[];

/** The newest version of the file format that this app knows. */
const FORMAT_VERSION = 1;

/** What cannot be seen when shown on its own: spaces, joiners, control characters and so on. */
const INVISIBLE = String.raw`[\p{Default_Ignorable_Code_Point}\p{Cc}\p{Z}]`;
const ONLY_INVISIBLE = new RegExp(`^${INVISIBLE}+$`, "u");
/** Also the combining marks that would attach to the quotation mark or code before them. */
const NEEDS_CODE = new RegExp(String.raw`^\p{M}+|${INVISIBLE}\p{M}*`, "gu");

function wrongStructure(problem: string): Error {
  return new Error(`the file is not a character palette: ${problem}`);
}

/** Read the text of a palette file. Throws an error with the reason if that is not possible. */
export function parsePalette(content: string): PaletteCharacters {
  let data: unknown;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Error(`the file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw wrongStructure("it must hold a JSON object");
  }
  const { version, characters } = data as { version?: unknown; characters?: unknown };
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw wrongStructure('"version" must be a whole number, 1 or higher');
  }
  // Check this first: a newer version may have another structure.
  if (version > FORMAT_VERSION) {
    throw new Error("the file was made by a newer version of the app; update the app to open it");
  }
  if (!Array.isArray(characters) || !characters.every((c) => typeof c === "string" && c !== "")) {
    throw wrongStructure('"characters" must be a list of texts that are not empty');
  }
  return characters as string[];
}

function toCodes(text: string): string {
  // By UTF-16 unit, since JSON writes characters above U+FFFF as two codes.
  return text.split("").map((c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`).join("");
}

export function serializePalette(characters: PaletteCharacters): string {
  const list = characters.map((c) => `"${JSON.stringify(c).slice(1, -1).replace(NEEDS_CODE, toCodes)}"`);
  return `{\n  "version": ${FORMAT_VERSION},\n  "characters": [${list.join(", ")}]\n}\n`;
}

/** Replace codes such as U+00A0 by their characters. Impossible codes stay as they are. */
function replaceCodes(text: string): string {
  return text.replace(/U\+([0-9A-F]{4,6})/gi, (code, hex: string) => {
    const value = parseInt(hex, 16);
    const isSurrogate = value >= 0xd800 && value <= 0xdfff;
    return value > 0x10ffff || isSurrogate ? code : String.fromCodePoint(value);
  });
}

/**
 * Add the characters in `text`, which are separated by whitespace, to the end. Leaves out
 * those already in the palette. Whitespace characters can be given as codes, such as U+00A0.
 */
export function addCharacters(palette: PaletteCharacters, text: string): PaletteCharacters {
  const entries = text.split(/\s+/u).filter((c) => c !== "").map(replaceCodes);
  const added = [...new Set(entries)].filter((c) => !palette.includes(c));
  return added.length === 0 ? palette : [...palette, ...added];
}

export function removeCharacter(palette: PaletteCharacters, index: number): PaletteCharacters {
  return palette.filter((_, i) => i !== index);
}

/** Move a character so that it ends up at index `to`. */
export function moveCharacter(palette: PaletteCharacters, from: number, to: number): PaletteCharacters {
  const next = [...palette];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Unicode codes, such as "U+0065 U+0301". */
export function characterCodes(character: string): string {
  return Array.from(
    character,
    (c) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
  ).join(" ");
}

const INVISIBLE_LABELS: Readonly<Record<string, string>> = {
  "\t": "TAB",
  " ": "SP",
  "\u00A0": "NBSP",
  "\u00AD": "SHY",
  "\u034F": "CGJ",
  "\u2002": "ENSP",
  "\u2003": "EMSP",
  "\u2007": "FSP",
  "\u2008": "PSP",
  "\u2009": "THSP",
  "\u200A": "HSP",
  "\u200B": "ZWSP",
  "\u200C": "ZWNJ",
  "\u200D": "ZWJ",
  "\u200E": "LRM",
  "\u200F": "RLM",
  "\u202F": "NNBSP",
  "\u205F": "MMSP",
  "\u2060": "WJ",
  "\u3000": "IDSP",
};

/** What to show on a character's button, so that it can be seen. */
export function characterLabel(character: string): { readonly text: string; readonly invisible: boolean } {
  if (ONLY_INVISIBLE.test(character)) {
    return { text: INVISIBLE_LABELS[character] ?? characterCodes(character).replaceAll("U+", ""), invisible: true };
  }
  // A combining mark needs something to sit on.
  return { text: /^\p{M}/u.test(character) ? `\u25CC${character}` : character, invisible: false };
}
