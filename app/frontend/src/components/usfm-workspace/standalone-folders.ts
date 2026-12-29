import { createContext } from "react";

/**
 * For each open file that is not in the current folder (a standalone file): the
 * name of the folder it is in, by file id. Shown next to the file name in tabs,
 * because files from different folders can have the same name.
 */
export type StandaloneFolders = ReadonlyMap<string, string>;

export const NO_STANDALONE_FOLDERS: StandaloneFolders = new Map();

export const StandaloneFoldersContext = createContext<StandaloneFolders>(NO_STANDALONE_FOLDERS);

/** Name of the folder that contains `path`, which may use `/` or `\` separators. */
export function parentFolderName(path: string): string {
  return path.split(/[\\/]+/).filter(Boolean).at(-2) ?? "";
}
