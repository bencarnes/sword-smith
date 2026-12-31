import type { ReactNode } from "react";

export const panelButtonClass =
  "rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-800 hover:bg-gray-50 disabled:opacity-50 disabled:hover:bg-white dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700 dark:disabled:hover:bg-gray-800";

/** What a panel needs to know about its file. */
export interface CompanionFileInfo {
  /** Changes when another file takes this one's place. */
  readonly id: number;
  readonly name: string;
  /** Missing for one that has not been saved yet. */
  readonly path?: string;
}

export interface CompanionFileActions {
  /** Start an empty one and return its id. */
  readonly onNew: () => number;
  readonly onLoad: () => void;
  readonly onLoadFolderFile: (id: string) => void;
  readonly onSave: () => void;
  readonly onSaveAs: () => void;
}

export interface CompanionFilePanelProps extends CompanionFileActions {
  /** Start of the test ids. */
  readonly testId: string;
  /** Shown when nothing is loaded. */
  readonly noneText: string;
  /** Heading of the list of files in the open folder. */
  readonly folderListLabel: string;
  /** `null` when nothing is loaded. */
  readonly file: CompanionFileInfo | null;
  readonly dirty: boolean;
  /** The files of this kind in the open folder. Offered as a list when there are several. */
  readonly folderFiles: readonly { readonly id: string; readonly name: string }[];
  /** Shown to the right of the name. */
  readonly headerAction?: ReactNode;
  /** Shown after the file buttons. */
  readonly extraAction?: ReactNode;
  readonly children?: ReactNode;
}

/** Sidebar panel for a file kept next to the USFM files, such as a character palette or a review. */
export function CompanionFilePanel({
  testId,
  noneText,
  folderListLabel,
  file,
  dirty,
  folderFiles,
  headerAction,
  extraAction,
  children,
  onNew,
  onLoad,
  onLoadFolderFile,
  onSave,
  onSaveAs,
}: CompanionFilePanelProps) {
  const folderList =
    folderFiles.length > 1 ? (
      <div className="flex shrink-0 flex-col gap-1 border-b border-gray-200 px-3 py-2 dark:border-gray-700">
        <p className="text-xs text-gray-600 dark:text-gray-400">{folderListLabel}</p>
        <ul className="max-h-32 overflow-y-auto" data-testid={`${testId}-folder-list`}>
          {folderFiles.map((entry) => {
            const current = entry.id === file?.path;
            return (
              <li key={entry.id}>
                <button
                  type="button"
                  aria-current={current || undefined}
                  title={entry.id}
                  onClick={() => onLoadFolderFile(entry.id)}
                  className={`w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 ${
                    current ? "font-semibold" : ""
                  }`}
                >
                  {entry.name}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ) : null;

  const loadButton = (
    <button type="button" className={panelButtonClass} onClick={onLoad} data-testid={`${testId}-load`}>
      Load…
    </button>
  );

  if (!file) {
    return (
      <div className="flex min-h-0 flex-1 flex-col text-sm" data-testid={testId}>
        {folderList}
        <p className="p-3 text-gray-600 dark:text-gray-400">{noneText}</p>
        <div className="flex flex-wrap gap-2 px-3">
          {loadButton}
          <button type="button" className={panelButtonClass} onClick={onNew} data-testid={`${testId}-new`}>
            New
          </button>
          {extraAction}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid={testId}>
      {folderList}
      <div className="flex items-center gap-2 border-b border-gray-200 px-3 py-2 dark:border-gray-700">
        <div
          className={`min-w-0 flex-1 truncate text-sm ${dirty ? "italic" : ""}`}
          title={file.path ?? file.name}
          data-testid={`${testId}-name`}
        >
          {file.name}
          {dirty ? (
            <span role="img" aria-label="Unsaved changes" title="Unsaved changes">
              {" "}
              ●
            </span>
          ) : null}
        </div>
        {headerAction}
      </div>
      {children}
      <div className="flex shrink-0 flex-wrap gap-2 border-t border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
        {loadButton}
        <button
          type="button"
          className={panelButtonClass}
          disabled={!dirty}
          onClick={onSave}
          data-testid={`${testId}-save`}
        >
          Save
        </button>
        <button type="button" className={panelButtonClass} onClick={onSaveAs} data-testid={`${testId}-save-as`}>
          Save as…
        </button>
        {extraAction}
      </div>
    </div>
  );
}
