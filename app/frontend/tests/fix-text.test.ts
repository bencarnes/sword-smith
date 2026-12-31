import { describe, expect, it } from "bun:test";
import { diffWords, findFixPlaces } from "../src/components/review/fix-text.js";
import { findUsfmVerse } from "../src/model/index.js";

describe("findFixPlaces", () => {
  const find = (text: string, current: string, proposed: string, range = { from: 0, to: text.length }) => {
    const { places, alreadyApplied } = findFixPlaces(text, range, { current, proposed });
    return [places.map((p) => p.from), alreadyApplied];
  };

  it("finds every exact place within the range", () => {
    expect(find("God god God", "God", "Lord")).toEqual([[0, 8], false]);
    expect(find("God god God", "God", "Lord", { from: 1, to: 10 })).toEqual([[], false]);
    expect(find("aaaa", "aa", "b")).toEqual([[0, 2], false]);
    expect(find("abc", "", "b")).toEqual([[], true]);
  });

  it("does not apply a fix again where the proposed text already is", () => {
    expect(find("the Holy Spirit", "Spirit", "Holy Spirit")).toEqual([[], true]);
    expect(find("Holy Spirit, Spirit", "Spirit", "Holy Spirit")).toEqual([[13], true]);
  });

  it("finds the current text when it includes the proposed text", () => {
    expect(find("one and only Son", "one and only", "only")).toEqual([[0], true]);
  });

  it("can remove text", () => {
    expect(find("in Judah", " in", "")).toEqual([[], false]);
    expect(find("went in Judah", " in", "")).toEqual([[4], false]);
  });
});

describe("diffWords", () => {
  const show = (before: string, after: string) =>
    diffWords(before, after)
      .map(({ kind, text }) => (kind === "same" ? text : kind === "removed" ? `[-${text}]` : `[+${text}]`))
      .join("");

  it("marks whole words", () => {
    expect(show("the spirit of God", "the Spirit of God")).toBe("the [-spirit][+Spirit] of God");
    expect(show("one and only", "only")).toBe("[-one and ]only");
    expect(show("a, b", "a b")).toBe("a[-,] b");
    expect(show("cafe\u0301 x", "cafe x")).toBe("[-cafe\u0301][+cafe] x");
    expect(show("", "new")).toBe("[+new]");
    expect(show("same", "same")).toBe("same");
  });

  it("does not compare very long texts word by word", () => {
    expect(diffWords("a ".repeat(2000), "b ".repeat(2000)).map((p) => p.kind)).toEqual(["removed", "added"]);
  });
});

describe("findUsfmVerse", () => {
  const usfm = "\\id GEN\n\\c 1\n\\p \\v 1 One \\v 2-3 Two\n\\q three\n\\v 4a Four \\v 4b more\n\\c 2\n\\v 1 Last";
  const verse = (chapter: string, number: string) => {
    const found = findUsfmVerse(usfm, { book: "GEN", chapter, verse: number });
    return "missing" in found ? found.missing : usfm.slice(found.from, found.to);
  };

  it("covers the text from after the number to the next verse or chapter", () => {
    expect(verse("1", "1")).toBe(" One ");
    expect(verse("1", "3")).toBe(" Two\n\\q three\n");
    expect(verse("1", "4a")).toBe(" Four ");
    expect(verse("2", "1")).toBe(" Last");
    expect(verse("2", "2")).toBe("verse");
  });

  it("covers all parts of a verse that is split", () => {
    expect(verse("1", "4")).toBe(" Four \\v 4b more\n");
  });

  it("stops at a second book", () => {
    const text = "\\id GEN\n\\c 1\n\\v 1 A\n\\id EXO\nB";
    expect(findUsfmVerse(text, { chapter: "1", verse: "1" })).toEqual({ from: 17, to: 20 });
  });
});
