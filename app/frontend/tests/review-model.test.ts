import { describe, expect, it } from "bun:test";
import { Ajv } from "ajv";
import {
  commentDateLabel,
  EMPTY_REVIEW,
  listFindings,
  newComment,
  newFinding,
  NO_FILTER,
  parseReview,
  placeLabel,
  removeFinding,
  REVIEW_SCHEMA_TEXT,
  serializeReview,
  updateFinding,
  usedTypes,
  withLevel,
  type Finding,
  type Review,
} from "../src/components/review/review-model.js";
import { findUsfmPlace, usfmPlaceAtOffset } from "../src/model/index.js";

const file = (...findings: object[]) => JSON.stringify({ version: 1, findings });
const finding = (id: string, rest: Partial<Finding> = {}): Finding => ({
  id,
  resolved: false,
  comments: [],
  ...rest,
});

const EXAMPLE = `{
  "version": 1,
  "findings": [
    {
      "id": "6f1c2a9e",
      "book": "GEN",
      "chapter": "1",
      "verse": "3",
      "type": "spelling",
      "resolved": false,
      "comments": [
        {
          "text": "Should this be capitalized?",
          "author": "Ruth",
          "date": "2026-12-31T09:30:00Z"
        }
      ],
      "fix": {
        "current": "the spirit of God",
        "proposed": "the Spirit of God"
      }
    },
    {
      "id": "b",
      "resolved": true,
      "comments": []
    }
  ]
}
`;

/** Files that are refused, with part of the reason. */
const REFUSED: [string, string][] = [
  ["{", "not valid JSON"],
  ['{"version": 2, "findings": 1}', "newer version"],
  ["[]", "a JSON object"],
  ['{"version": 0, "findings": []}', '"version"'],
  ['{"$schema": 1, "version": 1, "findings": []}', '"$schema"'],
  ['{"version": 1}', '"findings" must be a list'],
  ['{"version": 1, "findings": [], "title": ""}', 'unknown field "title"'],
  [file({ book: "GEN" }), 'finding 1 has no "id"'],
  [file({ id: "a" }, { id: "a" }), 'two findings have the id "a"'],
  [file({ id: "a", chapter: "1" }), "a chapter but no book"],
  [file({ id: "a", book: "GEN", verse: "1" }), "a verse but no chapter"],
  [file({ id: "a", book: "GEN", chapter: 1 }), '"chapter" of finding 1 must be text'],
  [file({ id: " " }), '"id"'],
  [file({ id: "a", book: "GEN 1" }), "spaces"],
  [file({ id: "a", type: "" }), '"type"'],
  [file({ id: "a", comments: [{ text: "x", author: "" }] }), '"author"'],
  [file({ id: "a", comments: [{ text: "x", mood: "" }] }), 'unknown field "mood"'],
  [file({ id: "a", fix: { current: "", proposed: "" } }), "must not be empty"],
  [file({ id: "a", severity: 1 }), 'unknown field "severity"'],
  [file({ id: "a", resolved: "no" }), "true or false"],
  [file({ id: "a", comments: [{}] }), 'comment 1 of finding 1 must have a "text"'],
  [file({ id: "a", fix: { current: "a" } }), "proposed"],
];

/** Files that are accepted. */
const ACCEPTED = [
  file(),
  file({ id: "a" }, { id: "b", book: "gen", resolved: true, comments: [{ text: "" }] }),
  file({ id: "a", book: "GEN", chapter: "1", fix: { current: " ", proposed: "" } }),
  file({ id: "a", comments: [{ text: "x", author: "Ruth", date: "last week" }] }),
];

describe("review file format", () => {
  it("writes back exactly what it read", () => {
    expect(serializeReview(parseReview(EXAMPLE))).toBe(EXAMPLE);
  });

  it("fills in what is left out, and writes book codes in upper case", () => {
    expect(parseReview(file({ id: "a", book: "gen" })).findings[0]).toMatchObject({
      book: "GEN",
      resolved: false,
      comments: [],
    });
  });

  it("reads all four levels, and keeps a fix on any of them", () => {
    const fix = { current: "a", proposed: "" };
    const review = parseReview(
      file(
        { id: "1", fix },
        { id: "2", book: "GEN", fix },
        { id: "3", book: "GEN", chapter: "1", fix },
        { id: "4", book: "GEN", chapter: "1", verse: "1-2", fix },
      ),
    );
    expect(review.findings.map(placeLabel)).toEqual(["Whole Bible", "GEN", "GEN 1", "GEN 1:1-2"]);
    expect(parseReview(serializeReview(review)).findings.every((f) => f.fix?.current === "a")).toBe(true);
  });

  it("refuses files with a reason", () => {
    for (const [text, reason] of REFUSED) expect(() => parseReview(text)).toThrow(reason);
  });

  it("leaves out comments without text", () => {
    const review: Review = { findings: [finding("a", { comments: [{ text: " " }, { text: "x" }] })] };
    expect(parseReview(serializeReview(review)).findings[0]!.comments).toEqual([
      { text: "x", author: undefined, date: undefined },
    ]);
  });
});

describe("schema of review files", () => {
  // Strict: also fails on mistakes in the schema itself.
  const validate = new Ajv({ strict: true, allowUnionTypes: false }).compile(JSON.parse(REVIEW_SCHEMA_TEXT));

  it("accepts the files that the app accepts", () => {
    for (const text of [EXAMPLE, ...ACCEPTED]) {
      expect(() => parseReview(text)).not.toThrow();
      expect([text, validate(JSON.parse(text)), validate.errors]).toEqual([text, true, null]);
      // What the app writes is valid too.
      expect(validate(JSON.parse(serializeReview(parseReview(text))))).toBe(true);
    }
  });

  it("refuses the files that the app refuses", () => {
    for (const [text, reason] of REFUSED) {
      // A schema can't check JSON syntax or that ids are unique.
      if (reason === "not valid JSON" || reason.startsWith("two findings")) continue;
      expect([text, validate(JSON.parse(text))]).toEqual([text, false]);
    }
  });

  it("describes every field", () => {
    const { properties, definitions } = JSON.parse(REVIEW_SCHEMA_TEXT);
    const fields = [properties, ...Object.values<any>(definitions).map((d) => d.properties)].flatMap(Object.entries);
    expect(fields).toHaveLength(16);
    for (const [name, field] of fields) {
      const described = field.$ref ? definitions[field.$ref.split("/").pop()] : field;
      expect([name, typeof described.description]).toEqual([name, "string"]);
    }
  });

  it("can be named in a review file, which keeps it", () => {
    const text = EXAMPLE.replace("{\n", '{\n  "$schema": "./usfmrev.schema.json",\n');
    expect(serializeReview(parseReview(text))).toBe(text);
    expect(validate(JSON.parse(text))).toBe(true);
  });
});

describe("editing a review", () => {
  it("adds, changes and removes findings", () => {
    const added = newFinding(EMPTY_REVIEW, { book: "GEN" }, newComment(undefined));
    expect(added.id).toMatch(/^[0-9a-f]{8}$/);
    const review = updateFinding({ findings: [added, finding("b")] }, added.id, (f) => ({ ...f, type: "x" }));
    expect(review.findings.map((f) => f.type)).toEqual(["x", undefined]);
    expect(removeFinding(review, added.id).findings.map((f) => f.id)).toEqual(["b"]);
  });

  it("changes the level, filling in from the cursor when that fits", () => {
    const cursor = { book: "EXO", chapter: "2", verse: "5" };
    const label = (f: Finding, level: Parameters<typeof withLevel>[1]) => placeLabel(withLevel(f, level, cursor));
    expect(label(finding("a"), "verse")).toBe("EXO 2:5");
    expect(label(finding("a", { book: "GEN" }), "verse")).toBe("GEN 1:1");
    expect(label(finding("a", { book: "EXO", chapter: "3" }), "verse")).toBe("EXO 3:1");
    expect(label(finding("a", { book: "GEN", chapter: "4", verse: "2" }), "chapter")).toBe("GEN 4");
    expect(label(finding("a", { book: "GEN", chapter: "4" }), "book")).toBe("GEN");
    expect(label(finding("a", { book: "GEN" }), "bible")).toBe("Whole Bible");
  });
});

describe("names and dates of comments", () => {
  it("puts the time on a new comment, and a name only if there is one", () => {
    const comment = newComment(" Ruth ");
    expect(comment).toMatchObject({ text: "", author: "Ruth" });
    expect(comment.date).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    expect(Math.abs(Date.parse(comment.date!) - Date.now())).toBeLessThan(5000);
    expect(newComment("  ").author).toBeUndefined();
    expect(newComment(undefined).author).toBeUndefined();
  });

  it("shows dates in a readable form, but leaves other text alone", () => {
    expect(commentDateLabel("last week")).toBe("last week");
    const day = commentDateLabel("2026-12-31");
    expect(day).toContain("31");
    expect(day).not.toContain(":");
    expect(commentDateLabel("2026-12-15T12:30:00Z")).toMatch(/2026.*:30/);
  });
});

describe("listing findings", () => {
  const at = (place: string, rest: Partial<Finding> = {}) => {
    const [book, chapter, verse] = place.split(/[ :]/);
    return finding(place, { book: book || undefined, chapter, verse, ...rest });
  };

  it("sorts by place, in the order of the books", () => {
    const places = ["ZZZ", "MAT 1", "EXO 1", "GEN 10", "GEN 2:10", "GEN 2:3a", "GEN 2:3", "GEN 2:1-2", "GEN 2", "GEN", ""];
    const review = { findings: places.map((p) => at(p)) };
    expect(listFindings(review, NO_FILTER).map((f) => f.id)).toEqual([...places].reverse());
  });

  it("filters by resolved and by type, whatever the case", () => {
    const review = {
      findings: [
        at("GEN 1", { type: "Spelling" }),
        at("GEN 2", { type: "spelling", resolved: true }),
        at("GEN 3", { type: "accuracy" }),
        at("GEN 4"),
      ],
    };
    expect([...usedTypes(review)]).toEqual([
      ["accuracy", "accuracy"],
      ["spelling", "Spelling"],
      ["", undefined],
    ]);
    const ids = (showResolved: boolean, ...types: string[]) =>
      listFindings(review, { showResolved, types }).map((f) => f.id);
    expect(ids(false)).toEqual(["GEN 1", "GEN 3", "GEN 4"]);
    expect(ids(true, "spelling")).toEqual(["GEN 1", "GEN 2"]);
    expect(ids(false, "spelling", "")).toEqual(["GEN 1", "GEN 4"]);
    // Otherwise removing the last finding of a type would hide all others for no visible reason.
    expect(ids(true, "gone")).toHaveLength(4);
  });
});

describe("usfmPlaceAtOffset", () => {
  const usfm = "\\id gen Genesis\n\\h Gen\n\\c 1\n\\p\n\\v 1 One \\cat x\\cat*\n\\v 2-3 Two\n\\c 2\n\\s Title\n\\v 1 Three\n\\id EXO\n";
  const at = (text: string) => placeLabel(usfmPlaceAtOffset(usfm, usfm.indexOf(text)));

  it("finds the book, chapter and verse", () => {
    expect(at("\\h")).toBe("GEN");
    expect(at("\\p")).toBe("GEN 1");
    expect(at("x\\cat")).toBe("GEN 1:1");
    expect(at("\\v 2-3")).toBe("GEN 1:2-3");
    expect(at("Title")).toBe("GEN 2");
    expect(at("Three")).toBe("GEN 2:1");
    expect(placeLabel(usfmPlaceAtOffset(usfm, usfm.length))).toBe("EXO");
  });

  it("uses the first book before its marker, and nothing without a book", () => {
    expect(usfmPlaceAtOffset("\n\\id GEN", 0)).toEqual({ book: "GEN" });
    expect(usfmPlaceAtOffset("\\c 1\n\\v 1 x", 9)).toEqual({});
  });
});

describe("findUsfmPlace", () => {
  const usfm = "\\id GEN\n\\c 1\n\\v 1-2 A\n\\v 3a B\n\\v 3b C\n\\v 4 D\n\\v 10 E\n\\c 2\n\\v 1 F\n\\id EXO\n\\c 3\n\\v 1 G\n";
  const find = (chapter?: string, verse?: string) => {
    const found = findUsfmPlace(usfm, { book: "GEN", chapter, verse });
    return "missing" in found ? found : usfm.slice(found.offset).split("\n")[0];
  };

  it("finds the start of the book, chapter and verse", () => {
    expect(find()).toBe("\\id GEN");
    expect(find("2")).toBe("\\c 2");
    expect(find("2", "1")).toBe("\\v 1 F");
    expect(find("1", "3b")).toBe("\\v 3b C");
  });

  it("finds verses in bridges and parts", () => {
    expect(find("1", "2")).toBe("\\v 1-2 A");
    expect(find("1", "3")).toBe("\\v 3a B");
    expect(find("1", "4a")).toBe("\\v 4 D");
    expect(find("1", "4-5")).toBe("\\v 4 D");
    expect(findUsfmPlace("\\id GEN\n\\c 1\n\\v 1\u200F-2 A", { chapter: "1", verse: "2" })).toEqual({ offset: 13 });
  });

  it("tells what is missing", () => {
    expect(find("9")).toEqual({ missing: "chapter" });
    expect(find("9", "1")).toEqual({ missing: "chapter" });
    expect(find("2", "2")).toEqual({ missing: "verse" });
    expect(find("1", "3c")).toEqual({ missing: "verse" });
    expect(find("3", "1")).toEqual({ missing: "chapter" }); // of the second book
  });
});
