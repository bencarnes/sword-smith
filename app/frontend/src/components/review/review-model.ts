import { getStandardUsfmBookOrderIndex, type UsfmPlace } from "../../model/index.js";
import reviewSchema from "./usfmrev.schema.json";
import { isObject, parseVersionedJson, wrongStructure } from "../companion-file/versioned-json.js";

export interface ReviewComment {
  readonly text: string;
  readonly author?: string;
  /** ISO 8601. */
  readonly date?: string;
}

/** A change that a finding proposes. */
export interface ReviewFix {
  /** Empty only while the user has not entered it yet. */
  readonly current: string;
  /** Empty to remove the text. */
  readonly proposed: string;
}

/** What someone noticed, and where. Without a book, it is about the whole Bible. */
export interface Finding extends UsfmPlace {
  /** Unique in the review. */
  readonly id: string;
  /** A code that is up to the user. */
  readonly type?: string;
  readonly resolved: boolean;
  /** The first one describes the finding. */
  readonly comments: readonly ReviewComment[];
  readonly fix?: ReviewFix;
}

export interface Review {
  /** Where an editor can find the schema of the file, if it says so. */
  readonly schema?: string;
  readonly findings: readonly Finding[];
}

export const EMPTY_REVIEW: Review = { findings: [] };

/** The newest version of the file format that this app knows. */
const FORMAT_VERSION = 1;

// ---- file format ----

function refuse(problem: string): Error {
  return wrongStructure("a review", problem);
}

/** Refuse fields that this app does not know, because saving would lose them. */
function checkFields(object: Record<string, unknown>, known: readonly string[], where: string) {
  const unknown = Object.keys(object).find((key) => !known.includes(key));
  if (unknown != null) throw refuse(`${where} has an unknown field "${unknown}"`);
}

function optionalText(object: Record<string, unknown>, key: string, where: string): string | undefined {
  const value = object[key];
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.trim() === "") {
    throw refuse(`"${key}" of ${where} must be text, or be left out`);
  }
  return value;
}

function parseComment(data: unknown, where: string): ReviewComment {
  if (!isObject(data) || typeof data.text !== "string") throw refuse(`${where} must have a "text"`);
  checkFields(data, ["text", "author", "date"], where);
  return {
    text: data.text,
    author: optionalText(data, "author", where),
    date: optionalText(data, "date", where),
  };
}

function parseFix(data: unknown, where: string): ReviewFix {
  if (!isObject(data) || typeof data.current !== "string" || typeof data.proposed !== "string") {
    throw refuse(`${where} must have a "current" and a "proposed" text`);
  }
  checkFields(data, ["current", "proposed"], where);
  if (data.current === "") throw refuse(`"current" of ${where} must not be empty`);
  return { current: data.current, proposed: data.proposed };
}

function parseFinding(data: unknown, where: string): Finding {
  if (!isObject(data)) throw refuse(`${where} must be a JSON object`);
  checkFields(data, ["id", "book", "chapter", "verse", "type", "resolved", "comments", "fix"], where);
  const id = optionalText(data, "id", where);
  if (id === undefined) throw refuse(`${where} has no "id"`);
  const book = optionalText(data, "book", where);
  const chapter = optionalText(data, "chapter", where);
  const verse = optionalText(data, "verse", where);
  for (const [key, value] of Object.entries({ book, chapter, verse })) {
    if (value !== undefined && /\s/.test(value)) throw refuse(`"${key}" of ${where} must not have spaces`);
  }
  if (chapter !== undefined && book === undefined) throw refuse(`${where} has a chapter but no book`);
  if (verse !== undefined && chapter === undefined) throw refuse(`${where} has a verse but no chapter`);
  const { resolved = false, comments = [], fix } = data;
  if (typeof resolved !== "boolean") throw refuse(`"resolved" of ${where} must be true or false`);
  if (!Array.isArray(comments)) throw refuse(`"comments" of ${where} must be a list`);
  return {
    id,
    book: book?.toUpperCase(),
    chapter,
    verse,
    type: optionalText(data, "type", where),
    resolved,
    comments: comments.map((c, i) => parseComment(c, `comment ${i + 1} of ${where}`)),
    fix: fix === undefined ? undefined : parseFix(fix, `the fix of ${where}`),
  };
}

/** Read the text of a review file. Throws an error with the reason if that is not possible. */
export function parseReview(content: string): Review {
  const data = parseVersionedJson(content, "a review", FORMAT_VERSION);
  checkFields(data, ["$schema", "version", "findings"], "the file");
  if (!Array.isArray(data.findings)) throw refuse('"findings" must be a list');
  const findings = data.findings.map((f, i) => parseFinding(f, `finding ${i + 1}`));
  const ids = new Set<string>();
  for (const { id } of findings) {
    if (ids.has(id)) throw refuse(`two findings have the id "${id}"`);
    ids.add(id);
  }
  return { schema: optionalText(data, "$schema", "the file"), findings };
}

/**
 * Write a review as indented JSON with its fields in a fixed order, so that version control
 * shows small changes. Leaves out comments without text and fixes without a current text.
 */
export function serializeReview(review: Review): string {
  // JSON.stringify leaves out the fields that are undefined.
  const findings = review.findings.map(({ id, book, chapter, verse, type, resolved, comments, fix }) => ({
    id,
    book,
    chapter,
    verse,
    type,
    resolved,
    comments: comments
      .filter((c) => c.text.trim() !== "")
      .map(({ text, author, date }) => ({ text, author, date })),
    // A fix without its current text is not finished, and the format does not allow it.
    fix: fix && fix.current !== "" ? { current: fix.current, proposed: fix.proposed } : undefined,
  }));
  return `${JSON.stringify({ $schema: review.schema, version: FORMAT_VERSION, findings }, null, 2)}\n`;
}

/** The JSON Schema of review files, for people and tools that write them. Keep it in step with the above. */
export const REVIEW_SCHEMA_TEXT = `${JSON.stringify(reviewSchema, null, 2)}\n`;

// ---- editing ----

function newId(review: Review): string {
  for (;;) {
    const id = crypto.getRandomValues(new Uint32Array(1))[0]!.toString(16).padStart(8, "0");
    if (!review.findings.some((f) => f.id === id)) return id;
  }
}

/** An empty comment to fill in, with the current time and, if there is one, the user's name. */
export function newComment(author: string | undefined): ReviewComment {
  return {
    text: "",
    author: author?.trim() || undefined,
    date: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
  };
}

/**
 * A finding at `place` that is not in the review yet. `excerpt` is the text it is about, if any:
 * it starts a fix, which proposes no change yet.
 */
export function newFinding(review: Review, place: UsfmPlace, comment: ReviewComment, excerpt = ""): Finding {
  const fix = excerpt === "" ? undefined : { current: excerpt, proposed: excerpt };
  return { id: newId(review), ...place, resolved: false, comments: [comment], fix };
}

export function updateFinding(review: Review, id: string, change: (finding: Finding) => Finding): Review {
  return { ...review, findings: review.findings.map((f) => (f.id === id ? change(f) : f)) };
}

export function removeFinding(review: Review, id: string): Review {
  return { ...review, findings: review.findings.filter((f) => f.id !== id) };
}

export type FindingLevel = "bible" | "book" | "chapter" | "verse";

export function findingLevel({ book, chapter, verse }: UsfmPlace): FindingLevel {
  return verse != null ? "verse" : chapter != null ? "chapter" : book != null ? "book" : "bible";
}

/** Change the level. What the finding does not have yet comes from `suggestion`, if it fits. */
export function withLevel(finding: Finding, level: FindingLevel, suggestion: UsfmPlace): Finding {
  if (level === "bible") return { ...finding, book: undefined, chapter: undefined, verse: undefined };
  const book = finding.book ?? suggestion.book ?? "GEN";
  const near = book === suggestion.book ? suggestion : {};
  const chapter = finding.chapter ?? near.chapter ?? "1";
  const verse = finding.verse ?? (chapter === near.chapter ? near.verse : undefined) ?? "1";
  return {
    ...finding,
    book,
    chapter: level === "book" ? undefined : chapter,
    verse: level === "verse" ? verse : undefined,
  };
}

// ---- listing ----

/** Such as "GEN 1:3". */
export function placeLabel({ book, chapter, verse }: UsfmPlace): string {
  if (book == null) return "Whole Bible";
  return `${book}${chapter == null ? "" : ` ${chapter}`}${verse == null ? "" : `:${verse}`}`;
}

/** The date of a comment in the user's own time and format, or as it is if it is no date. */
export function commentDateLabel(date: string): string {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  // A date without a time is the same day everywhere.
  return /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? parsed.toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" })
    : parsed.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

const numericCollator = new Intl.Collator("en", { numeric: true });

/** Orders by place: first what is about more, then the order of the books. */
export function comparePlaces(a: UsfmPlace, b: UsfmPlace): number {
  const bookOrder = (book?: string) =>
    book == null ? -1 : (getStandardUsfmBookOrderIndex(book) ?? Number.MAX_SAFE_INTEGER);
  return (
    bookOrder(a.book) - bookOrder(b.book) ||
    numericCollator.compare(a.book ?? "", b.book ?? "") ||
    numericCollator.compare(a.chapter ?? "", b.chapter ?? "") ||
    numericCollator.compare(a.verse ?? "", b.verse ?? "")
  );
}

/** Types that differ only in upper and lower case are the same. Empty for no type. */
export function typeKey(type: string | undefined): string {
  return type?.toLowerCase() ?? "";
}

/** The types used in a review by their key, each as first written. No type comes last. */
export function usedTypes(review: Review): ReadonlyMap<string, string | undefined> {
  const types = new Map<string, string | undefined>();
  for (const { type } of review.findings) {
    if (!types.has(typeKey(type))) types.set(typeKey(type), type);
  }
  return new Map(
    [...types].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : numericCollator.compare(a, b))),
  );
}

export interface FindingFilter {
  readonly showResolved: boolean;
  /** Keys of the types to show. Those that no finding has are ignored; without any, all show. */
  readonly types: readonly string[];
}

export const NO_FILTER: FindingFilter = { showResolved: true, types: [] };

/** Whether the filter can hide anything in this review. */
export function isFiltering(review: Review, { showResolved, types }: FindingFilter): boolean {
  const used = usedTypes(review);
  return !showResolved || types.some((key) => used.has(key));
}

/** The findings that pass the filter, in the order of their places. */
export function listFindings(review: Review, filter: FindingFilter): readonly Finding[] {
  const used = usedTypes(review);
  const types = filter.types.filter((key) => used.has(key));
  return review.findings
    .filter(
      (f) =>
        (filter.showResolved || !f.resolved) && (types.length === 0 || types.includes(typeKey(f.type))),
    )
    .sort(comparePlaces);
}
