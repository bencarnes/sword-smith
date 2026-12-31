import type { SettingsHost } from "../settings-pane/settings-model.js";

/**
 * Host interface that supplies the {@link UsfmShell} with access to the underlying
 * file system (or any other storage backend). The shell never touches the file
 * system directly — production hosts (the Wails app) and the
 * test fixture implement this same shape so the shell stays portable.
 *
 * Also persists application settings via {@link SettingsHost}.
 */
export interface UsfmShellRecentFolder {
  /** Absolute path of the folder. */
  readonly path: string;
  /** Display name (typically the folder basename). */
  readonly label: string;
}

export interface UsfmShellHost extends SettingsHost {
  /**
   * Stable, human-readable label for the source — for example a folder name.
   * Shown in the file browser folder selector.
   */
  readonly label: string;
  /** Absolute path of the currently opened folder (shown as a tooltip). */
  readonly folderPath: string;
  /** Recently opened folders, most recent first. */
  listRecentFolders(): Promise<readonly UsfmShellRecentFolder[]>;
  /** Switch to a folder by absolute path. */
  openFolder(path: string): Promise<void>;
  /** Prompt the user to pick a new folder to open. */
  pickFolder(): Promise<void>;
  /**
   * Prompt the user to pick a single USFM file from any folder, without changing the
   * current folder. Returns `null` when the user cancels. A file in the current folder
   * must have the same id as in {@link listFiles}, so it is never opened as a second document.
   */
  pickFile(): Promise<UsfmShellFileEntry | null>;
  /**
   * Return the list of USFM files in the currently selected folder. Just enough
   * info to populate the browser and run global search; full contents are loaded
   * lazily via {@link readFile}.
   */
  listFiles(): Promise<readonly UsfmShellFileEntry[]>;
  /**
   * Return the USFM content for a file (or `null` if the file no longer exists).
   * Called when the user opens a file and when global search needs the body.
   * Reject when the file cannot be read as text: the shell shows the reason and does not open it.
   */
  readFile(fileId: string): Promise<string | null>;
  /**
   * Read only the lines needed to index a file in the sidebar picker (through `\id` /
   * `\toc*` metadata, stopping before the first `\c` chapter marker). When omitted, the
   * shell scans {@link readFile} output in memory.
   */
  readFilePickerHeader?(fileId: string): Promise<string | null>;
  /**
   * Persist edited USFM for a file. When provided, the shell saves on explicit user action
   * (toolbar Save or Ctrl+S) instead of auto-saving on every edit. Reject when the file cannot
   * be written: the shell shows the reason and keeps the changes.
   */
  writeFile?(fileId: string, content: string): Promise<void>;
  /**
   * List the companion files of a kind in the current folder. `error` says why the folder
   * could not be read.
   */
  listFolderCompanions(kind: CompanionFileKind): Promise<UsfmShellFolderCompanions>;
  /** Read a file listed by {@link listFolderCompanions}. Rejects if unreadable. */
  readCompanion(kind: CompanionFileKind, path: string): Promise<UsfmShellCompanionFile>;
  /**
   * Prompt the user to pick a companion file from any folder. Returns `null` on cancel, rejects
   * if unreadable.
   */
  pickCompanion(kind: CompanionFileKind): Promise<UsfmShellCompanionFile | null>;
  /** Write a companion file back to where it came from. */
  saveCompanion(path: string, content: string): Promise<void>;
  /**
   * Prompt the user for a file and write a companion file to it. Suggests `currentPath` or, when
   * that is empty, a new name in `folderPath`. Returns `null` when the user cancels.
   */
  saveCompanionAs(options: {
    readonly kind: CompanionFileKind;
    readonly currentPath: string;
    readonly folderPath: string;
    readonly content: string;
  }): Promise<UsfmShellCompanionFile | null>;
  /** Prompt the user for a file and write the JSON Schema of review files to it, unless they cancel. */
  exportReviewSchema(content: string): Promise<void>;
}

/**
 * A companion file is not USFM itself, but is kept in the same folder as the USFM files and
 * found by its extension: a character palette (`*.charpal`) or a review (`*.usfmrev`).
 */
export type CompanionFileKind = "palette" | "review";

export interface UsfmShellCompanionFile {
  readonly path: string;
  /** File name without the folder. */
  readonly name: string;
  readonly content: string;
}

export interface UsfmShellFolderCompanions {
  /** Empty when no folder is open. */
  readonly folderPath: string;
  /** The `id` of each is its path. */
  readonly files: readonly UsfmShellFileEntry[];
  readonly error?: string;
}

export interface UsfmShellFileEntry {
  /** Stable identifier (e.g. file path, URI). Used as the tab key + cache key. */
  readonly id: string;
  /** Display name (typically the file basename). */
  readonly name: string;
}
