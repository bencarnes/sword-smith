import { describe, expect, it } from "bun:test";
import {
  addCharacters,
  characterCodes,
  characterLabel,
  moveCharacter,
  parsePalette,
  removeCharacter,
  serializePalette,
} from "../src/components/character-palette/palette-model.js";

const COMBINING_ACUTE = "\u0301";

describe("palette file format", () => {
  const file = (characters: string) => `{"version": 1, "characters": ${characters}}`;

  it("reads the characters, also after a byte order mark", () => {
    expect(parsePalette(`\uFEFF${file('["é", "c\\u0301", "\\u00a0"]')}`)).toEqual(["é", "c\u0301", "\u00A0"]);
    expect(parsePalette(file("[]"))).toEqual([]);
  });

  it("writes what cannot be seen as codes, and the rest as it is", () => {
    const characters = ["é", "\u05D0", "\u0301", "\u00A0", "\u200D\u0301", '"', "\\", "𐤀", "\u{E0001}"];
    const text = serializePalette(characters);
    expect(text).toBe(
      '{\n  "version": 1,\n  "characters": ["é", "\u05D0", "\\u0301", "\\u00a0", "\\u200d\\u0301", "\\"", "\\\\", "𐤀", "\\udb40\\udc01"]\n}\n',
    );
    expect(parsePalette(text)).toEqual(characters);
  });

  it("keeps a mark with its letter, so words of the script stay readable", () => {
    expect(serializePalette(["c\u0301"])).toContain('["c\u0301"]');
  });

  it("refuses other files with a reason", () => {
    expect(() => parsePalette("é ñ")).toThrow("not valid JSON");
    expect(() => parsePalette("")).toThrow("not valid JSON");
    expect(() => parsePalette('{"version": 2, "characters": {}}')).toThrow("newer version");
    for (const text of ["null", "[]", "{}", '{"version": "1", "characters": []}', '{"version": 0, "characters": []}']) {
      expect(() => parsePalette(text)).toThrow("not a character palette");
    }
    for (const characters of ['"é"', "[1]", '[""]', "null"]) {
      expect(() => parsePalette(file(characters))).toThrow('"characters"');
    }
  });
});

describe("editing a palette", () => {
  const palette = ["a", "b", "c", "d"];

  it("adds new characters to the end, skipping known ones", () => {
    expect(addCharacters(palette, " e a  f e ")).toEqual([...palette, "e", "f"]);
    expect(addCharacters(palette, "a b")).toBe(palette);
    expect(addCharacters([], `c${COMBINING_ACUTE} ${COMBINING_ACUTE}`)).toEqual([`c${COMBINING_ACUTE}`, COMBINING_ACUTE]);
  });

  it("accepts codes, also for whitespace", () => {
    expect(addCharacters([], "U+00A0 u+2009 U+0065U+0301 U+10900")).toEqual(["\u00A0", "\u2009", "e\u0301", "𐤀"]);
    expect(addCharacters([], "U+D800 U+110000 U+")).toEqual(["U+D800", "U+110000", "U+"]);
  });

  it("removes a character", () => {
    expect(removeCharacter(palette, 2)).toEqual(["a", "b", "d"]);
  });

  it("moves a character to exactly the requested index", () => {
    expect(moveCharacter(palette, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveCharacter(palette, 3, 1)).toEqual(["a", "d", "b", "c"]);
  });
});

describe("showing a character", () => {
  it("gives its Unicode codes", () => {
    expect(characterCodes("ʼ")).toBe("U+02BC");
    expect(characterCodes(`e${COMBINING_ACUTE}`)).toBe("U+0065 U+0301");
    expect(characterCodes("𐤀")).toBe("U+10900");
  });

  it("makes combining marks and invisible characters visible", () => {
    expect(characterLabel("é")).toEqual({ text: "é", invisible: false });
    expect(characterLabel(COMBINING_ACUTE)).toEqual({ text: `◌${COMBINING_ACUTE}`, invisible: false });
    expect(characterLabel("\u200D")).toEqual({ text: "ZWJ", invisible: true });
    expect(characterLabel("\u00A0")).toEqual({ text: "NBSP", invisible: true });
    expect(characterLabel("\u2066")).toEqual({ text: "2066", invisible: true });
  });
});
