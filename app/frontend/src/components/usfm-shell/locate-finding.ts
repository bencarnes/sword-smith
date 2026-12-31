import { findUsfmPlace, type UsfmFilePickerGroups, type UsfmPlace } from "../../model/index.js";
import { normalizeLineEndings } from "./line-offsets.js";

/** Where a place is in the files of the open folder, or why it can't be found. */
export type LocatedPlace =
  | { readonly fileId: string; readonly offset: number }
  | { readonly problem: string };

/** Find the file by its book code, not its name, and the place in its text. `place` must have a book. */
export async function locatePlace(
  place: UsfmPlace,
  catalog: UsfmFilePickerGroups,
  readFile: (fileId: string) => Promise<string | null>,
): Promise<LocatedPlace> {
  const files = [
    ...catalog.oldTestament,
    ...catalog.newTestament,
    ...catalog.other,
    ...catalog.nonStandard,
  ].filter((f) => f.code !== "" && f.code === place.book);
  const [file] = files;
  if (!file) return { problem: `No file in this folder has the book ${place.book}.` };
  if (files.length > 1) {
    const names = files.map((f) => f.displayLabel).join(", ");
    return { problem: `Several files have the book ${place.book}: ${names}.` };
  }
  const text = await readFile(file.fileId);
  if (text == null) return { problem: `${file.displayLabel} does not exist anymore.` };
  const found = findUsfmPlace(normalizeLineEndings(text), place);
  if ("offset" in found) return { fileId: file.fileId, offset: found.offset };
  return {
    problem:
      found.missing === "chapter"
        ? `${file.displayLabel} has no chapter ${place.chapter}.`
        : `${file.displayLabel} has no verse ${place.verse} in chapter ${place.chapter}.`,
  };
}

/** The folder of a file, on any system. */
export function folderOf(path: string): string {
  const end = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  // The top folder keeps its separator, as in "/" and "C:\".
  return /^([A-Za-z]:)?$/.test(path.slice(0, end)) ? path.slice(0, end + 1) : path.slice(0, end);
}
