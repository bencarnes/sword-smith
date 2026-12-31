import { describe, expect, it } from "bun:test";
import {
  addCharacters,
  characterCodes,
  characterLabel,
  moveCharacter,
  paletteCharacters,
  parsePalette,
  removeCharacter,
  serializePalette,
} from "../src/components/character-palette/palette-model.js";

const COMBINING_ACUTE = "\u0301";

describe("palette file format", () => {
  it("splits on any whitespace and keeps combined letters together", () => {
    const palette = parsePalette(`\uFEFF  a\t b\n\n c${COMBINING_ACUTE}  ${COMBINING_ACUTE}\r\nd\n`);
    expect(paletteCharacters(palette)).toEqual(["a", "b", `c${COMBINING_ACUTE}`, COMBINING_ACUTE, "d"]);
  });

  it("keeps line breaks when saving", () => {
    for (const text of ["é ñ\nʼ ʻ\n", "é\r\n\r\nñ\r\n", "é ñ", ""]) {
      expect(serializePalette(parsePalette(text))).toBe(text);
    }
  });

  it("has no characters in an empty or blank file", () => {
    expect(paletteCharacters(parsePalette(""))).toEqual([]);
    expect(paletteCharacters(parsePalette(" \n\n "))).toEqual([]);
  });
});

describe("editing a palette", () => {
  const palette = parsePalette("a b\nc d\n");
  const after = (p: typeof palette) => serializePalette(p);

  it("adds new characters to the last line, skipping known ones", () => {
    expect(after(addCharacters(palette, " e a  f e "))).toBe("a b\nc d e f\n");
    expect(addCharacters(palette, "a b")).toBe(palette);
    expect(after(addCharacters(parsePalette(""), "x"))).toBe("x");
  });

  it("removes a character, and its line when that becomes empty", () => {
    expect(after(removeCharacter(palette, 2))).toBe("a b\nd\n");
    expect(after(removeCharacter(removeCharacter(palette, 2), 2))).toBe("a b\n");
    expect(after(removeCharacter(parsePalette("x"), 0))).toBe("");
    expect(removeCharacter(palette, 9)).toBe(palette);
  });

  it("moves a character to exactly the requested index", () => {
    const source = parsePalette("a b\nc d e\n\nf\n");
    const list = paletteCharacters(source);
    for (let from = 0; from < list.length; from++) {
      for (let to = 0; to < list.length; to++) {
        const expected = [...list];
        expected.splice(to, 0, ...expected.splice(from, 1));
        expect(paletteCharacters(moveCharacter(source, from, to))).toEqual(expected);
      }
    }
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
    expect(characterLabel("\u2066")).toEqual({ text: "2066", invisible: true });
  });
});
