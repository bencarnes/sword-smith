import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  forwardRef,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from "react";
import { createStubLanguageClient } from "../../language-service/stub-client.js";
import { createDocumentSessionManager } from "../../language-service/document-sessions.js";
import type { Diagnostic, UsfmLanguageClient } from "../../language-service/protocol.js";
import { UsfmWorkspace } from "../usfm-workspace/UsfmWorkspace.js";
import { dropTargetAtPoint } from "../usfm-workspace/drop-target.js";
import {
  buildWorkspaceModelFromInitialTabs,
  workspaceActivateTab,
  workspaceAppendTab,
  workspaceCloseTab,
  workspaceCloseTabs,
  workspaceMoveTabToGroup,
  workspaceReorderTabInGroup,
  workspaceOpenSettingsTab,
  workspaceRequestTabSelection,
  workspaceSetGridLayout,
  SETTINGS_TAB_ID,
  workspaceSetTabValue,
  workspaceSetTabDirty,
  workspaceMarkTabSaved,
  workspaceListDirtyEditorTabs,
  type UsfmWorkspaceModel,
  type WorkspaceGridDimension,
} from "../usfm-workspace/workspace-model.js";
import { FileErrorDialog } from "./file-error-dialog.js";
import { UnsavedChangesDialog } from "./unsaved-changes-dialog.js";
import {
  NO_STANDALONE_FOLDERS,
  parentFolderName,
  StandaloneFoldersContext,
  type StandaloneFolders,
} from "../usfm-workspace/standalone-folders.js";
import { SettingsProvider } from "../settings-pane/settings-context.js";
import { FileBrowser } from "./file-browser.js";
import { FileSearch, type SearchMatch } from "./search.js";
import { ErrorsPanel } from "./errors-panel.js";
import {
  BugIcon,
  CollapseDownIcon,
  CollapseLeftIcon,
  DocIcon,
  ExpandRightIcon,
  ExpandUpIcon,
  FindingsIcon,
  GearIcon,
  CharactersIcon,
  QuoteBalloonIcon,
  SearchIcon,
} from "./shell-icons.js";
import {
  applyLineEnding,
  detectLineEnding,
  lineColumnToSourceOffset,
  normalizeLineEndings,
  type LineEnding,
} from "./line-offsets.js";
import { findUsfmVerse, usfmPlaceAtOffset, type UsfmFilePickerGroups, type UsfmPlace } from "../../model/index.js";
import type { UsfmShellFileEntry, UsfmShellHost, UsfmShellRecentFolder } from "./host.js";
import type { CompanionFileInfo } from "../companion-file/CompanionFilePanel.js";
import { CharacterPalette } from "../character-palette/CharacterPalette.js";
import {
  parsePalette,
  serializePalette,
  type PaletteCharacters,
} from "../character-palette/palette-model.js";
import { FindingsPanel } from "../review/FindingsPanel.js";
import { ReviewPanel } from "../review/ReviewPanel.js";
import { useCompanionFile, type CompanionFormat } from "./use-companion-file.js";
import { folderOf, locatePlace } from "./locate-finding.js";
import { placeLabel, REVIEW_SCHEMA_TEXT, type Finding } from "../review/review-model.js";
import { useFixes } from "./use-fixes.js";
import { useReview } from "./use-review.js";
import type { UsfmPaneEditorCursor } from "../usfm-pane/UsfmPane.js";
import { buildUsfmFilePickerCatalog, EMPTY_FILE_CATALOG } from "./file-catalog.js";

export interface UsfmShellProps {
  readonly host: UsfmShellHost;
  /**
   * Language client serving diagnostics, syntax highlighting, and
   * completions for all editor tabs (e.g. the Wails-backed Go engine in
   * SwordSmith). Defaults to the inert stub client (`createStubLanguageClient`).
   */
  readonly languageClient?: UsfmLanguageClient;
  /** Initial expanded state for the left sidebar. Default `true`. */
  readonly defaultSidebarExpanded?: boolean;
  /** Initial expanded state for the bottom bar. Default `true`. */
  readonly defaultBottomExpanded?: boolean;
  /** Called with the name of the file in the active tab, or `null` when no file is active. */
  readonly onActiveFileChange?: (fileName: string | null) => void;
  readonly className?: string;
}

export interface UsfmShellHandle {
  /** Returns false when the user cancels; true when all dirty tabs were saved or discarded. */
  confirmExit(): Promise<boolean>;
  hasUnsavedChanges(): boolean;
}

type UnsavedCloseChoice = "save" | "discard" | "cancel";

type PendingTabClose = {
  readonly kind: "tab";
  readonly groupId: string;
  readonly tabId: string;
};

type PendingAppClose = {
  readonly kind: "app";
  readonly remainingTabIds: readonly string[];
};

type PendingCompanionClose = {
  readonly kind: "companion";
  /** Resolves to false when the user cancels the system's save dialog. */
  readonly save: () => Promise<boolean>;
};

type PendingClose = PendingTabClose | PendingAppClose | PendingCompanionClose;

/** The message of a failed host call. Wails rejects with plain strings, not Error objects. */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface ClosePrompt {
  readonly fileName: string;
  readonly pending: PendingClose;
  readonly note?: string;
  readonly saveError?: string;
  readonly resolve: (choice: UnsavedCloseChoice) => void;
}

interface FileError {
  readonly title: string;
  readonly message: string;
  readonly reason: string;
}

/** What the shell needs of a companion file to ask about its unsaved changes. */
interface UnsavedCompanion {
  hasUnsavedChanges(): boolean;
  displayName(): string;
  save(folderPath?: string): Promise<boolean>;
}

const PALETTE_FORMAT: CompanionFormat<PaletteCharacters> = {
  kind: "palette",
  newName: "the new character palette",
  empty: [],
  parse: parsePalette,
  serialize: serializePalette,
};

type SidebarTab = "files" | "search" | "palette" | "review";
type BottomTab = "errors" | "findings";

function companionFileInfo(
  current: { readonly id: number; readonly file: { readonly path: string; readonly name: string } | null } | null,
  newName: string,
): CompanionFileInfo | null {
  return current && { id: current.id, name: current.file?.name ?? newName, path: current.file?.path };
}

/** Pixels the pointer must travel before a file-row press is treated as a drag rather than a click. */
const FILE_DRAG_THRESHOLD_PX = 5;

export const UsfmShell = forwardRef<UsfmShellHandle, UsfmShellProps>(function UsfmShell(
  {
    host,
    languageClient: languageClientProp,
    defaultSidebarExpanded = true,
    defaultBottomExpanded = true,
    onActiveFileChange,
    className,
  },
  ref,
) {
  // One client instance serves every editor tab for the shell's lifetime.
  const languageClient = useMemo(
    () => languageClientProp ?? createStubLanguageClient(),
    [languageClientProp],
  );
  // Tabs showing the same file share one client document through this
  // manager (keyed by file id) and converge synchronously.
  const documentSessions = useMemo(
    () => createDocumentSessionManager(languageClient),
    [languageClient],
  );
  const [model, setModel] = useState<UsfmWorkspaceModel>(() => buildWorkspaceModelFromInitialTabs([]));
  const [fileEntries, setFileEntries] = useState<readonly UsfmShellFileEntry[]>([]);
  const [fileCatalog, setFileCatalog] = useState<UsfmFilePickerGroups>(EMPTY_FILE_CATALOG);
  const [filesLoading, setFilesLoading] = useState(true);
  const [folderRevision, setFolderRevision] = useState(0);
  const [recentFolders, setRecentFolders] = useState<readonly UsfmShellRecentFolder[]>([]);
  const [folderLabel, setFolderLabel] = useState(host.label);
  const [folderPath, setFolderPath] = useState(host.folderPath);

  const [sidebarExpanded, setSidebarExpanded] = useState(defaultSidebarExpanded);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("files");
  const [bottomExpanded, setBottomExpanded] = useState(defaultBottomExpanded);
  const [bottomTab, setBottomTab] = useState<BottomTab>("errors");

  // The active tab page is the active tab of the active tab group. Tracking the group (rather than a
  // bare tab id) lets newly opened files land in the group the user last interacted with, and keeps
  // a stable target when the active tab is closed.
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<readonly Diagnostic[]>([]);
  const [validating, setValidating] = useState(false);

  /** The line ending each opened file had on disk, by file id. The editor itself always uses LF. */
  const lineEndingsRef = useRef(new Map<string, LineEnding>());
  const documentReadersRef = useRef(new Map<string, () => string>());
  const diagnosticsByTabRef = useRef(new Map<string, readonly Diagnostic[]>());
  const activeTabIdRef = useRef<string | null>(null);
  const activeGroupIdRef = useRef<string | null>(null);
  const modelRef = useRef(model);
  modelRef.current = model;
  activeGroupIdRef.current = activeGroupId;

  const activeGroup = activeGroupId ? model.slots.find((s) => s.id === activeGroupId) ?? null : null;
  const activeTabId = activeGroup?.activeTabId ?? null;
  const activeTab = activeTabId ? model.tabsById[activeTabId] ?? null : null;
  // The errors panel only follows USFM editor tabs; the settings pane has no diagnostics.
  const activeEditorTab = activeTab && activeTab.kind !== "settings" ? activeTab : null;
  const activeFileName = activeEditorTab?.fileName ?? null;
  activeTabIdRef.current = activeTabId;

  useEffect(() => {
    onActiveFileChange?.(activeFileName);
  }, [activeFileName, onActiveFileChange]);

  // Open files that are not in the current folder. Worked out each time rather than stored with
  // the tabs, because tabs stay open when the user switches folders.
  const standaloneFolders = useMemo<StandaloneFolders>(() => {
    const inFolder = new Set(fileEntries.map((f) => f.id));
    const standalone = Object.values(model.tabsById).filter(
      (tab) => tab.kind !== "settings" && !inFolder.has(tab.fileId),
    );
    if (standalone.length === 0) return NO_STANDALONE_FOLDERS;
    return new Map(standalone.map((tab) => [tab.fileId, parentFolderName(tab.fileId)]));
  }, [fileEntries, model.tabsById]);
  const standaloneFoldersRef = useRef(standaloneFolders);
  standaloneFoldersRef.current = standaloneFolders;
  /** File name for messages, with the folder when the file is not in the current one. */
  const describeFile = useCallback((tab: { readonly fileId: string; readonly fileName: string }) => {
    const folder = standaloneFoldersRef.current.get(tab.fileId);
    return folder ? `${tab.fileName} (in ${folder})` : tab.fileName;
  }, []);

  // Shown one at a time: changing folders can lead to one of each for the palette and the review.
  const [closePrompts, setClosePrompts] = useState<readonly ClosePrompt[]>([]);
  const closePrompt = closePrompts[0] ?? null;
  const [fileErrors, setFileErrors] = useState<readonly FileError[]>([]);
  const fileError = fileErrors[0] ?? null;
  const showFileError = useCallback((error: FileError) => setFileErrors((p) => [...p, error]), []);

  /**
   * Ask what to do with a tab's unsaved changes. "save" means the dialog has
   * already saved the file; it stays open for as long as saving fails.
   */
  const askUnsavedClose = useCallback((fileName: string, pending: PendingClose, note?: string) => {
    return new Promise<UnsavedCloseChoice>((resolve) => {
      setClosePrompts((p) => [...p, { fileName, pending, note, resolve }]);
    });
  }, []);

  const finishClosePrompt = (prompt: ClosePrompt, choice: UnsavedCloseChoice) => {
    prompt.resolve(choice);
    setClosePrompts((p) => p.filter((other) => other.pending !== prompt.pending));
  };

  // ---- character palette and review ----

  /** The editor cursor of each tab that has an editor, by tab id. */
  const [editorCursors, setEditorCursors] = useState<ReadonlyMap<string, UsfmPaneEditorCursor>>(
    () => new Map(),
  );
  const handleTabEditorCursorChange = useCallback(
    (tabId: string, cursor: UsfmPaneEditorCursor | null) => {
      setEditorCursors((prev) => {
        const next = new Map(prev);
        if (cursor) next.set(tabId, cursor);
        else next.delete(tabId);
        return next;
      });
    },
    [],
  );
  const activeCursor = activeTabId ? editorCursors.get(activeTabId) ?? null : null;

  /** What a companion file asks and tells the user. `noun` is as in "the character palette". */
  const companionMessages = (noun: string, file: () => UnsavedCompanion) => ({
    confirmReplace: async (reason: "load" | "folder", folderPath: string) => {
      const choice = await askUnsavedClose(
        file().displayName(),
        { kind: "companion", save: () => file().save(folderPath) },
        reason === "folder"
          ? `The ${noun} is closed because you changed folders. Cancel keeps it open in the new folder.`
          : undefined,
      );
      return choice !== "cancel";
    },
    onLoadError: (reason: string) =>
      showFileError({
        title: `${noun[0]!.toUpperCase()}${noun.slice(1)} not loaded`,
        message: `The ${noun} could not be loaded.`,
        reason,
      }),
  });

  const palette = useCompanionFile({
    format: PALETTE_FORMAT,
    host,
    folderRevision,
    ...companionMessages("character palette", (): UnsavedCompanion => palette),
  });
  const review = useReview({
    host,
    folderRevision,
    ...companionMessages("review", (): UnsavedCompanion => review.file),
  });

  const saveFromPanel = (noun: string, save: () => Promise<boolean>) => {
    save().catch((error: unknown) =>
      showFileError({
        title: `${noun[0]!.toUpperCase()}${noun.slice(1)} not saved`,
        message: `The ${noun} could not be saved. Your changes are still in the panel.`,
        reason: errorText(error),
      }),
    );
  };

  const exportingSchemaRef = useRef(false);
  const handleExportSchema = async () => {
    if (exportingSchemaRef.current) return;
    exportingSchemaRef.current = true;
    try {
      await host.exportReviewSchema(REVIEW_SCHEMA_TEXT);
    } catch (error) {
      showFileError({
        title: "Schema not exported",
        message: "The schema of review files could not be saved.",
        reason: errorText(error),
      });
    } finally {
      exportingSchemaRef.current = false;
    }
  };

  const activeEditorText = () =>
    activeEditorTab ? (documentReadersRef.current.get(activeEditorTab.id)?.() ?? activeEditorTab.value) : "";

  /** Where the cursor is in the active editor. Without an editor, the book of the active file. */
  const currentPlace = (): UsfmPlace =>
    activeEditorTab ? usfmPlaceAtOffset(activeEditorText(), activeCursor?.getSelection()?.from ?? 0) : {};

  /** The text selected in the active editor, or empty if any of it is outside the verse at `place`. */
  const selectedTextIn = (place: UsfmPlace): string => {
    const selection = activeCursor?.getSelection();
    if (!selection || selection.from === selection.to || place.verse == null) return "";
    const text = activeEditorText();
    if (usfmPlaceAtOffset(text, selection.from).book !== place.book) return "";
    const verse = findUsfmVerse(text, place);
    if ("missing" in verse || selection.from < verse.from || selection.to > verse.to) return "";
    return text.slice(selection.from, selection.to);
  };

  /** Save a tab's file. Rejects, leaving the tab unsaved, when the host cannot write it. */
  const saveTabById = useCallback(
    async (tabId: string, valueOverride?: string) => {
      const tab = modelRef.current.tabsById[tabId];
      if (!tab || tab.kind === "settings") return;
      // `tab.value` lags behind typing, so prefer the live editor text.
      const body = valueOverride ?? documentReadersRef.current.get(tabId)?.() ?? tab.value;
      if (host.writeFile) {
        const lineEnding = lineEndingsRef.current.get(tab.fileId) ?? "\n";
        await host.writeFile(tab.fileId, applyLineEnding(body, lineEnding));
      }
      setModel((p) => workspaceMarkTabSaved(workspaceSetTabValue(p, tabId, body), tabId));
    },
    [host],
  );

  const closeTabNow = useCallback((groupId: string, tabId: string) => {
    setModel((p) => workspaceCloseTab(p, groupId, tabId));
  }, []);

  const handleSaveTab = useCallback(
    (tabId: string, value: string) => {
      saveTabById(tabId, value).catch((error: unknown) => {
        const tab = modelRef.current.tabsById[tabId];
        const fileName = tab ? describeFile(tab) : "The file";
        showFileError({
          title: "File not saved",
          message: `${fileName} could not be saved. Your changes are still in the open tab.`,
          reason: errorText(error),
        });
      });
    },
    [describeFile, saveTabById],
  );

  const handleMarkTabDirty = useCallback((tabId: string) => {
    setModel((p) => workspaceSetTabDirty(p, tabId));
  }, []);

  const handleCloseTab = useCallback(
    (groupId: string, tabId: string) => {
      const tab = modelRef.current.tabsById[tabId];
      if (!tab || tab.kind === "settings" || !tab.dirty) {
        closeTabNow(groupId, tabId);
        return;
      }
      void (async () => {
        const choice = await askUnsavedClose(describeFile(tab), { kind: "tab", groupId, tabId });
        if (choice === "cancel") return;
        closeTabNow(groupId, tabId);
      })();
    },
    [askUnsavedClose, closeTabNow, describeFile],
  );

  // Close a batch of tabs from one group (the "Close Others" / "Close All" tab menu actions),
  // prompting once per unsaved file. Cancelling any prompt aborts the whole action so nothing closes.
  const closeTabs = useCallback(
    (groupId: string, tabIds: readonly string[]) => {
      if (tabIds.length === 0) return;
      void (async () => {
        for (const tabId of tabIds) {
          const tab = modelRef.current.tabsById[tabId];
          if (!tab || tab.kind === "settings" || !tab.dirty) continue;
          const choice = await askUnsavedClose(describeFile(tab), { kind: "tab", groupId, tabId });
          if (choice === "cancel") return;
        }
        setModel((p) => workspaceCloseTabs(p, groupId, tabIds));
      })();
    },
    [askUnsavedClose, describeFile],
  );

  const handleCloseOtherTabs = useCallback(
    (groupId: string, keepTabId: string) => {
      const group = modelRef.current.slots.find((s) => s.id === groupId);
      if (!group) return;
      closeTabs(groupId, group.tabIds.filter((t) => t !== keepTabId));
    },
    [closeTabs],
  );

  const handleCloseAllTabs = useCallback(
    (groupId: string) => {
      const group = modelRef.current.slots.find((s) => s.id === groupId);
      if (!group) return;
      closeTabs(groupId, [...group.tabIds]);
    },
    [closeTabs],
  );

  const companions: readonly UnsavedCompanion[] = [palette, review.file];
  const companionsRef = useRef(companions);
  companionsRef.current = companions;

  const confirmExit = useCallback(async (): Promise<boolean> => {
    // The same file can be open as several tabs that share one dirty buffer; prompt once per file.
    const seenFiles = new Set<string>();
    let remaining = workspaceListDirtyEditorTabs(modelRef.current)
      .filter((tab) => (seenFiles.has(tab.fileId) ? false : (seenFiles.add(tab.fileId), true)))
      .map((tab) => tab.id);
    while (remaining.length > 0) {
      const tabId = remaining[0]!;
      const tab = modelRef.current.tabsById[tabId];
      if (!tab) {
        remaining = remaining.slice(1);
        continue;
      }
      const choice = await askUnsavedClose(describeFile(tab), { kind: "app", remainingTabIds: remaining });
      if (choice === "cancel") return false;
      remaining = remaining.slice(1);
    }
    for (const file of companionsRef.current) {
      if (!file.hasUnsavedChanges()) continue;
      const choice = await askUnsavedClose(file.displayName(), { kind: "companion", save: () => file.save() });
      if (choice === "cancel") return false;
    }
    return true;
  }, [askUnsavedClose, describeFile]);

  const hasUnsavedChanges = useCallback(
    () =>
      workspaceListDirtyEditorTabs(modelRef.current).length > 0 ||
      companionsRef.current.some((file) => file.hasUnsavedChanges()),
    [],
  );

  useImperativeHandle(
    ref,
    () => ({ confirmExit, hasUnsavedChanges }),
    [confirmExit, hasUnsavedChanges],
  );

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges()) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges]);

  // Load file list and build sidebar picker groups (reads each file once; bodies are not cached).
  useEffect(() => {
    let cancelled = false;
    setFilesLoading(true);
    setFolderLabel(host.label);
    setFolderPath(host.folderPath);
    void host.listRecentFolders().then((recent) => {
      if (!cancelled) setRecentFolders(recent);
    });
    host
      .listFiles()
      .then(async (list) => {
        if (cancelled) return;
        setFileEntries(list);
        const catalog = await buildUsfmFilePickerCatalog(list, host);
        if (!cancelled) setFileCatalog(catalog);
      })
      .finally(() => {
        if (!cancelled) setFilesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [host, folderRevision]);

  const refreshFolder = useCallback(() => {
    setFolderRevision((v) => v + 1);
  }, []);

  const handleOpenFolder = useCallback(
    (path: string) => {
      void host.openFolder(path).then(refreshFolder);
    },
    [host, refreshFolder],
  );

  const handlePickFolder = useCallback(() => {
    void host.pickFolder().then(refreshFolder);
  }, [host, refreshFolder]);

  // Keep the active tab group pointing at a real slot; default to the first slot.
  useEffect(() => {
    if (activeGroupId && model.slots.some((s) => s.id === activeGroupId)) return;
    setActiveGroupId(model.slots[0]?.id ?? null);
  }, [model, activeGroupId]);

  // Diagnostics are pushed per tab by the language client (via each tab's
  // editor) whenever an analysis lands; no debounce or polling here.
  const handleTabDiagnostics = useCallback((tabId: string, diags: readonly Diagnostic[]) => {
    diagnosticsByTabRef.current.set(tabId, diags);
    if (activeTabIdRef.current === tabId) {
      setDiagnostics(diags);
      setValidating(false);
    }
  }, []);

  const handleRegisterDocumentReader = useCallback((tabId: string, reader: () => string) => {
    documentReadersRef.current.set(tabId, reader);
    return () => documentReadersRef.current.delete(tabId);
  }, []);

  // Show the active editor tab's latest diagnostics when it changes; a tab
  // without any yet is still waiting for its first pushed analysis.
  useEffect(() => {
    if (!activeTabId) {
      setDiagnostics([]);
      setValidating(false);
      return;
    }
    const tab = modelRef.current.tabsById[activeTabId];
    if (!tab || tab.kind === "settings") {
      setDiagnostics([]);
      setValidating(false);
      return;
    }
    setDiagnostics(diagnosticsByTabRef.current.get(activeTabId) ?? []);
    setValidating(!diagnosticsByTabRef.current.has(activeTabId));
  }, [activeTabId]);

  // ---- workspace callbacks ----

  const handleActivateTab = useCallback((groupId: string, tabId: string) => {
    setModel((p) => workspaceActivateTab(p, groupId, tabId));
    setActiveGroupId(groupId);
  }, []);

  // Pressing anywhere inside a tab group makes it the active tab page (errors panel + open target).
  const handleActivateGroup = useCallback((groupId: string) => {
    setActiveGroupId(groupId);
  }, []);

  const handleUpdateTabValue = useCallback((tabId: string, value: string) => {
    setModel((p) => workspaceSetTabValue(p, tabId, value));
  }, []);

  const handleReorderTabInGroup = useCallback(
    (groupId: string, tabId: string, toIndex: number) =>
      setModel((p) => workspaceReorderTabInGroup(p, groupId, tabId, toIndex)),
    [],
  );

  const handleMoveTabToGroup = useCallback(
    (detail: { tabId: string; fromGroupId: string; toGroupId: string; insertIndex: number }) =>
      setModel((p) => workspaceMoveTabToGroup(p, detail)),
    [],
  );

  const handleChangeGridLayout = useCallback(
    (rows: WorkspaceGridDimension, cols: WorkspaceGridDimension) =>
      setModel((p) => workspaceSetGridLayout(p, rows, cols)),
    [],
  );

  const handleOpenSettings = useCallback(() => {
    const targetGroupId = activeGroupIdRef.current ?? modelRef.current.slots[0]?.id;
    // Settings is a singleton: if it already lives in another group, that group becomes active.
    const existing = modelRef.current.slots.find((s) => s.tabIds.includes(SETTINGS_TAB_ID));
    setModel((p) => workspaceOpenSettingsTab(p, { groupId: targetGroupId }));
    setActiveGroupId(existing?.id ?? targetGroupId ?? null);
  }, []);

  // ---- file open / focus ----

  const openFile = useCallback(
    async (
      entry: UsfmShellFileEntry,
      opts?: {
        readonly selection?: { from: number; to: number };
        /** Open into this specific tab group (e.g. a drag-drop target) instead of the active group. */
        readonly targetGroupId?: string;
      },
    ) => {
      const fileId = entry.id;

      // Resolve the destination group: an explicit drop target, else the active group, else slot 0.
      const requestedGroupId =
        opts?.targetGroupId && model.slots.some((s) => s.id === opts.targetGroupId)
          ? opts.targetGroupId
          : null;
      const targetGroupId =
        requestedGroupId ??
        (activeGroupId && model.slots.some((s) => s.id === activeGroupId) ? activeGroupId : null) ??
        model.slots[0]?.id;
      if (!targetGroupId) return;

      // A file may appear at most once per group. If the destination already shows it, just focus
      // that tab (opening into a different group, however, deliberately creates a second tab so the
      // same file can be viewed in multiple groups).
      const targetSlot = model.slots.find((s) => s.id === targetGroupId);
      const existingInTarget =
        targetSlot?.tabIds.find((tid) => model.tabsById[tid]?.fileId === fileId) ?? null;
      if (existingInTarget) {
        setModel((p) => {
          let next = workspaceActivateTab(p, targetGroupId, existingInTarget);
          if (opts?.selection) {
            next = workspaceRequestTabSelection(next, existingInTarget, opts.selection.from, opts.selection.to);
          }
          return next;
        });
        setActiveGroupId(targetGroupId);
        return;
      }

      // If the file is already open in another group, reuse its live buffer (content + dirty state)
      // so both tabs edit the same document; otherwise load the persisted body from the host.
      const openElsewhere =
        Object.values(model.tabsById).find((t) => t.kind !== "settings" && t.fileId === fileId) ?? null;
      let value: string;
      let savedValue: string;
      let dirty: boolean;
      if (openElsewhere) {
        value = openElsewhere.value;
        savedValue = openElsewhere.savedValue;
        dirty = openElsewhere.dirty;
      } else {
        let raw: string | null;
        try {
          raw = await host.readFile(entry.id);
        } catch (error) {
          showFileError({
            title: "File not opened",
            message: `${entry.name} could not be opened.`,
            reason: errorText(error),
          });
          return;
        }
        if (raw == null) return;
        // The editor holds LF text; keep the tab value in the same offset
        // space so selection requests and scroll sync line up with it.
        const usfm = normalizeLineEndings(raw);
        lineEndingsRef.current.set(fileId, detectLineEnding(raw));
        value = usfm;
        savedValue = usfm;
        dirty = false;
      }

      setModel((p) => {
        let next = workspaceAppendTab(p, {
          groupId: targetGroupId,
          tab: { fileId, fileName: entry.name, value, savedValue, dirty },
        });
        if (opts?.selection) {
          // The freshly appended tab is the target group's active tab.
          const newTabId = next.slots.find((s) => s.id === targetGroupId)?.activeTabId;
          if (newTabId) {
            next = workspaceRequestTabSelection(next, newTabId, opts.selection.from, opts.selection.to);
          }
        }
        return next;
      });
      setActiveGroupId(targetGroupId);
    },
    [host, model.slots, model.tabsById, activeGroupId],
  );

  // ---- open a single file from any folder ----

  const openFileRef = useRef(openFile);
  openFileRef.current = openFile;
  const pickingFileRef = useRef(false);

  const handlePickFile = useCallback(async () => {
    if (pickingFileRef.current) return;
    pickingFileRef.current = true;
    try {
      const entry = await host.pickFile();
      if (entry) await openFileRef.current(entry);
    } catch (error) {
      showFileError({
        title: "File not opened",
        message: "The file could not be opened.",
        reason: errorText(error),
      });
    } finally {
      pickingFileRef.current = false;
    }
  }, [host]);

  const dialogOpen = closePrompt != null || fileError != null;
  useEffect(() => {
    if (dialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "o") return;
      e.preventDefault();
      if (!e.repeat) void handlePickFile();
    };
    // Capture: the editor would otherwise handle Ctrl+O itself on macOS.
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [dialogOpen, handlePickFile]);

  // ---- drag a file from the sidebar into a tab group ----
  // Pointer-based to match the workspace's tab drag (see UsfmWorkspace for why not HTML5 DnD). The
  // workspace exposes its groups as DOM drop targets; we hit-test them with dropTargetAtPoint and
  // open the file into the group under the pointer on release.
  const fileDragRef = useRef<
    { entry: UsfmShellFileEntry; startX: number; startY: number; started: boolean } | null
  >(null);
  const fileGhostRef = useRef<HTMLDivElement>(null);
  const justDraggedFileRef = useRef(false);
  const [fileDropTargetGroupId, setFileDropTargetGroupId] = useState<string | null>(null);

  const beginFileDrag = useCallback(
    (e: ReactPointerEvent, entry: UsfmShellFileEntry) => {
      if (e.button !== 0) return;
      justDraggedFileRef.current = false;
      fileDragRef.current = { entry, startX: e.clientX, startY: e.clientY, started: false };

      const onMove = (ev: PointerEvent) => {
        const d = fileDragRef.current;
        if (!d) return;
        if (!d.started) {
          if (Math.hypot(ev.clientX - d.startX, ev.clientY - d.startY) < FILE_DRAG_THRESHOLD_PX) return;
          d.started = true;
          const g = fileGhostRef.current;
          if (g) {
            g.textContent = d.entry.name;
            g.classList.remove("hidden");
          }
          document.body.style.cursor = "grabbing";
          document.body.style.userSelect = "none";
        }
        const g = fileGhostRef.current;
        if (g) g.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 12}px)`;
        setFileDropTargetGroupId(dropTargetAtPoint(ev.clientX, ev.clientY)?.groupId ?? null);
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", cleanup);
        fileGhostRef.current?.classList.add("hidden");
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        fileDragRef.current = null;
        setFileDropTargetGroupId(null);
      };

      const onUp = (ev: PointerEvent) => {
        const d = fileDragRef.current;
        const started = d?.started ?? false;
        const draggedEntry = d?.entry;
        cleanup();
        if (started && draggedEntry) {
          justDraggedFileRef.current = true;
          const target = dropTargetAtPoint(ev.clientX, ev.clientY);
          if (target) void openFile(draggedEntry, { targetGroupId: target.groupId });
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", cleanup);
    },
    [openFile],
  );

  const consumeFileDragEnd = useCallback(() => {
    const v = justDraggedFileRef.current;
    justDraggedFileRef.current = false;
    return v;
  }, []);

  // ---- search ----

  // Search open files in their live editor buffers (unsaved edits shift
  // offsets) and everything else from disk.
  const readFileForSearch = useCallback(
    async (fileId: string) => {
      const tab = Object.values(modelRef.current.tabsById).find(
        (t) => t.kind !== "settings" && t.fileId === fileId,
      );
      if (tab) return documentReadersRef.current.get(tab.id)?.() ?? tab.value;
      return await host.readFile(fileId);
    },
    [host],
  );

  const onSelectSearchResult = useCallback(
    (m: SearchMatch) => {
      const entry = fileEntries.find((f) => f.id === m.fileId);
      if (entry) void openFile(entry, { selection: { from: m.from, to: m.to } });
    },
    [fileEntries, openFile],
  );

  // ---- findings ----

  const reviewPath = review.file.current?.file?.path;
  // A review without a file yet goes with whatever folder is open.
  const reviewFolder = reviewPath == null ? null : folderOf(reviewPath);
  const reviewIsElsewhere = reviewFolder != null && reviewFolder !== folderOf(`${folderPath.replace(/[\\/]+$/, "")}/x`);

  /** Why a finding's place was not found, and for which one, since its place can be edited. */
  const [findingProblem, setFindingProblem] = useState<{ readonly key: string; readonly text: string } | null>(null);
  const selectedFinding = review.selected;
  const findingKey = (finding: { readonly id: string } & UsfmPlace) =>
    [folderPath, finding.id, placeLabel(finding)].join("\n");
  const lastFindingClickRef = useRef(0);

  /** Show the place of a finding in an editor. It must have a book, and the review must be in the open folder. */
  const goToFinding = async (
    finding: Finding,
    isCurrent: () => boolean = () => true,
  ): Promise<{ readonly fileId: string } | { readonly problem: string }> => {
    if (filesLoading) {
      return { problem: "The files in the folder are still being read. Try again in a moment." };
    }
    try {
      const located = await locatePlace(finding, fileCatalog, readFileForSearch);
      if ("problem" in located) return located;
      const entry = fileEntries.find((f) => f.id === located.fileId);
      if (!entry) return { problem: "The file is not in the folder anymore." };
      if (isCurrent()) {
        await openFileRef.current(entry, { selection: { from: located.offset, to: located.offset } });
      }
      return located;
    } catch (error) {
      return { problem: `The file could not be read: ${errorText(error)}` };
    }
  };

  const handleSelectFinding = async (id: string) => {
    review.selectFinding(id);
    setSidebarExpanded(true);
    setSidebarTab("review");
    setFindingProblem(null);
    const click = ++lastFindingClickRef.current;
    const isCurrent = () => click === lastFindingClickRef.current; // or another finding was clicked since
    const finding = review.file.value.findings.find((f) => f.id === id);
    if (finding?.book == null || reviewIsElsewhere) return;
    const shown = await goToFinding(finding, isCurrent);
    if ("problem" in shown && isCurrent()) setFindingProblem({ key: findingKey(finding), text: shown.problem });
  };

  const fixes = useFixes({
    findings: review.file.value.findings,
    editor:
      activeEditorTab && activeCursor
        ? {
            fileId: activeEditorTab.fileId,
            cursor: activeCursor,
            getText: activeEditorText,
            select: ({ from, to }) => setModel((p) => workspaceRequestTabSelection(p, activeEditorTab.id, from, to)),
          }
        : null,
    goTo: goToFinding,
  });

  // ---- errors ----

  const onSelectDiagnostic = useCallback(
    (d: Diagnostic) => {
      if (!activeTabId) return;
      // Engine diagnostics carry the document offset directly; fall back to
      // line/column arithmetic over the live buffer otherwise.
      let offset = d.range.start.offset;
      if (offset == null) {
        const readDocument = documentReadersRef.current.get(activeTabId);
        const content = readDocument?.() ?? modelRef.current.tabsById[activeTabId]?.value ?? "";
        offset = lineColumnToSourceOffset(content, d.range.start.line, d.range.start.column);
      }
      setModel((p) => workspaceRequestTabSelection(p, activeTabId, offset, offset));
    },
    [activeTabId],
  );

  const activeFileIdForBrowser =
    activeTab && fileEntries.some((f) => f.id === activeTab.fileId) ? activeTab.fileId : null;

  const sidebarTabs = useMemo<readonly { id: SidebarTab; label: string; Icon: (p: { label?: string }) => ReactElement }[]>(
    () => [
      { id: "files", label: "Files", Icon: DocIcon },
      { id: "search", label: "Search", Icon: SearchIcon },
      { id: "palette", label: "Character palette", Icon: CharactersIcon },
      { id: "review", label: "Review", Icon: QuoteBalloonIcon },
    ],
    [],
  );

  const bottomTabs = useMemo<readonly { id: BottomTab; label: string; Icon: (p: { label?: string }) => ReactElement }[]>(
    () => [
      { id: "errors", label: "Errors", Icon: BugIcon },
      { id: "findings", label: "Findings", Icon: FindingsIcon },
    ],
    [],
  );

  return (
    <SettingsProvider host={host}>
      <div
        data-testid="usfm-shell"
        className={`flex h-full min-h-0 min-w-0 flex-row bg-white text-gray-900 dark:bg-gray-900 dark:text-gray-100 ${className ?? ""}`}
      >
      {/* Floating label that follows the pointer while dragging a file from the sidebar. */}
      <div
        ref={fileGhostRef}
        className="pointer-events-none fixed left-0 top-0 z-50 hidden max-w-[11rem] truncate rounded border border-gray-400 bg-white px-2 py-1 text-sm shadow-lg dark:border-gray-500 dark:bg-gray-800 dark:text-gray-100"
        aria-hidden
      />
      {/* Left sidebar — vertical tab rail + (when expanded) tab panel, spanning full height */}
      <aside
        className="flex min-h-0 shrink-0 flex-row border-r border-gray-300 bg-gray-100 dark:border-gray-600 dark:bg-gray-800"
        data-testid="usfm-shell-sidebar"
        aria-expanded={sidebarExpanded}
      >
        <div
          role="tablist"
          aria-orientation="vertical"
          className="flex w-10 shrink-0 flex-col items-stretch border-r border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800"
        >
          {sidebarTabs.map(({ id, label, Icon }) => {
            const selected = sidebarTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={label}
                title={label}
                onClick={() => {
                  if (!sidebarExpanded) setSidebarExpanded(true);
                  setSidebarTab(id);
                }}
                className={`flex h-10 items-center justify-center border-l-2 ${
                  selected && sidebarExpanded
                    ? "border-blue-600 bg-white text-gray-900 dark:border-blue-400 dark:bg-gray-900 dark:text-gray-100"
                    : "border-transparent text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
                }`}
                data-testid={`usfm-shell-sidebar-tab-${id}`}
              >
                <Icon />
              </button>
            );
          })}
          <div className="flex-1" />
          <button
            type="button"
            className="flex h-10 items-center justify-center text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
            aria-label="Settings"
            title="Settings"
            onClick={handleOpenSettings}
            data-testid="usfm-shell-sidebar-settings"
          >
            <GearIcon />
          </button>
          <button
            type="button"
            className="flex h-10 items-center justify-center text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
            aria-label={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            aria-pressed={!sidebarExpanded}
            title={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
            onClick={() => setSidebarExpanded((v) => !v)}
            data-testid="usfm-shell-sidebar-toggle"
          >
            {sidebarExpanded ? <CollapseLeftIcon /> : <ExpandRightIcon />}
          </button>
        </div>
        {sidebarExpanded ? (
          <div className="flex min-h-0 w-64 flex-col bg-white dark:bg-gray-900" data-testid="usfm-shell-sidebar-panel">
            {sidebarTab === "files" ? (
              <FileBrowser
                fileEntries={fileEntries}
                catalog={fileCatalog}
                activeFileId={activeFileIdForBrowser}
                onOpenFile={(entry) => void openFile(entry)}
                onFileDragStart={beginFileDrag}
                consumeFileDragEnd={consumeFileDragEnd}
                loading={filesLoading}
                folderLabel={folderLabel}
                folderPath={folderPath}
                recentFolders={recentFolders}
                onOpenFolder={handleOpenFolder}
                onPickFolder={handlePickFolder}
                onPickFile={() => void handlePickFile()}
              />
            ) : sidebarTab === "palette" ? (
              <CharacterPalette
                palette={companionFileInfo(palette.current, "New palette")}
                folderFiles={palette.folderFiles}
                characters={palette.value}
                dirty={palette.dirty}
                onInsert={activeCursor && ((text) => activeCursor.insertText(text))}
                onNew={palette.create}
                onLoad={() => void palette.load()}
                onLoadFolderFile={(path) => void palette.loadFolderFile(path)}
                onSave={() => saveFromPanel("character palette", () => palette.save())}
                onSaveAs={() => saveFromPanel("character palette", () => palette.saveAs())}
                onEdit={palette.edit}
              />
            ) : sidebarTab === "review" ? (
              <ReviewPanel
                file={companionFileInfo(review.file.current, "New review")}
                folderFiles={review.file.folderFiles}
                dirty={review.file.dirty}
                review={review.file.value}
                selected={review.selected}
                currentPlace={currentPlace}
                onNew={review.file.create}
                onLoad={() => void review.file.load()}
                onLoadFolderFile={(path) => void review.file.loadFolderFile(path)}
                onSave={() => saveFromPanel("review", () => review.file.save())}
                onSaveAs={() => saveFromPanel("review", () => review.file.saveAs())}
                onAddFinding={(comment) => {
                  const place = currentPlace();
                  review.addFinding(place, comment, selectedTextIn(place));
                }}
                fixProps={{
                  selectedText: () => (selectedFinding ? selectedTextIn(selectedFinding) : ""),
                  status: selectedFinding && fixes.statusOf(selectedFinding),
                  onAction:
                    selectedFinding && !reviewIsElsewhere
                      ? (action) => void fixes.run(action, selectedFinding)
                      : null,
                }}
                onChangeFinding={review.changeFinding}
                onRemoveFinding={review.removeFinding}
                onExportSchema={() => void handleExportSchema()}
              />
            ) : (
              <FileSearch
                files={fileEntries}
                readFile={readFileForSearch}
                onSelectResult={onSelectSearchResult}
                loadingFiles={filesLoading}
              />
            )}
          </div>
        ) : null}
      </aside>

      {/* Right column — workspace stacked above the bottom bar (bottom bar does not span under sidebar) */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-white dark:bg-gray-900" data-testid="usfm-shell-workspace-host">
          <StandaloneFoldersContext.Provider value={standaloneFolders}>
          <UsfmWorkspace
            gridRows={model.gridRows}
            gridCols={model.gridCols}
            slots={model.slots}
            tabsById={model.tabsById}
            onActivateTab={handleActivateTab}
            onActivateGroup={handleActivateGroup}
            onUpdateTabValue={handleUpdateTabValue}
            onMarkTabDirty={handleMarkTabDirty}
            onSaveTab={handleSaveTab}
            languageClient={languageClient}
            documentSessions={documentSessions}
            onTabDiagnostics={handleTabDiagnostics}
            onRegisterDocumentReader={handleRegisterDocumentReader}
            onTabEditorCursorChange={handleTabEditorCursorChange}
            onCloseTab={handleCloseTab}
            onCloseOtherTabs={handleCloseOtherTabs}
            onCloseAllTabs={handleCloseAllTabs}
            onReorderTabInGroup={handleReorderTabInGroup}
            onMoveTabToGroup={handleMoveTabToGroup}
            onChangeGridLayout={handleChangeGridLayout}
            externalDropTargetGroupId={fileDropTargetGroupId}
            className="min-h-0 flex-1"
          />
          </StandaloneFoldersContext.Provider>
        </main>

        <section
          className="flex shrink-0 flex-col border-t border-gray-300 bg-gray-100 dark:border-gray-600 dark:bg-gray-800"
          data-testid="usfm-shell-bottom-bar"
          aria-expanded={bottomExpanded}
        >
          <div
            role="tablist"
            aria-orientation="horizontal"
            className="flex h-8 shrink-0 items-stretch border-b border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-800"
          >
            {bottomTabs.map(({ id, label, Icon }) => {
              const selected = bottomTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={label}
                  title={label}
                  onClick={() => {
                    if (!bottomExpanded) setBottomExpanded(true);
                    setBottomTab(id);
                  }}
                  className={`flex w-10 items-center justify-center border-t-2 ${
                    selected && bottomExpanded
                      ? "border-blue-600 bg-white text-gray-900 dark:border-blue-400 dark:bg-gray-900 dark:text-gray-100"
                      : "border-transparent text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
                  }`}
                  data-testid={`usfm-shell-bottom-tab-${id}`}
                >
                  <Icon />
                  {id === "errors" && diagnostics.length > 0 ? (
                    <span className="ml-1 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-semibold text-white">
                      {diagnostics.length}
                    </span>
                  ) : null}
                </button>
              );
            })}
            <div className="flex-1" />
            <button
              type="button"
              className="flex w-10 items-center justify-center text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700"
              aria-label={bottomExpanded ? "Collapse bottom bar" : "Expand bottom bar"}
              aria-pressed={!bottomExpanded}
              title={bottomExpanded ? "Collapse bottom bar" : "Expand bottom bar"}
              onClick={() => setBottomExpanded((v) => !v)}
              data-testid="usfm-shell-bottom-toggle"
            >
              {bottomExpanded ? <CollapseDownIcon /> : <ExpandUpIcon />}
            </button>
          </div>
          {bottomExpanded ? (
            <div
              className="flex h-48 min-h-0 flex-col bg-white dark:bg-gray-900"
              data-testid="usfm-shell-bottom-panel"
            >
              {bottomTab === "errors" ? (
                <ErrorsPanel
                  activeFileName={activeFileName}
                  diagnostics={diagnostics}
                  onSelectDiagnostic={onSelectDiagnostic}
                  loading={validating && diagnostics.length === 0}
                />
              ) : (
                <FindingsPanel
                  review={review.file.current ? review.file.value : null}
                  filter={review.filter}
                  onFilterChange={review.setFilter}
                  selectedId={review.selected?.id ?? null}
                  onSelect={(id) => void handleSelectFinding(id)}
                  problem={
                    selectedFinding && findingProblem?.key === findingKey(selectedFinding) ? findingProblem.text : null
                  }
                  onOpenReviewFolder={
                    reviewIsElsewhere && reviewFolder != null ? () => handleOpenFolder(reviewFolder) : null
                  }
                  onResolvedChange={(id, resolved) => review.changeFinding(id, (f) => ({ ...f, resolved }))}
                />
              )}
            </div>
          ) : null}
        </section>
      </div>
      {closePrompt ? (
        <UnsavedChangesDialog
          fileName={closePrompt.fileName}
          saveError={closePrompt.saveError}
          note={closePrompt.note}
          onCancel={() => finishClosePrompt(closePrompt, "cancel")}
          onDiscard={() => finishClosePrompt(closePrompt, "discard")}
          onSave={() => {
            const pending = closePrompt.pending;
            void (async () => {
              try {
                if (pending.kind === "companion") {
                  // Canceling the system's save dialog goes back to this one.
                  if (!(await pending.save())) return;
                } else {
                  const tabId = pending.kind === "tab" ? pending.tabId : pending.remainingTabIds[0];
                  if (tabId) await saveTabById(tabId);
                }
              } catch (error) {
                // Keep asking, unless the user has already answered this prompt.
                setClosePrompts((p) =>
                  p.map((prompt) => (prompt.pending === pending ? { ...prompt, saveError: errorText(error) } : prompt)),
                );
                return;
              }
              finishClosePrompt(closePrompt, "save");
            })();
          }}
        />
      ) : null}
      {fileError ? (
        <FileErrorDialog
          title={fileError.title}
          message={fileError.message}
          reason={fileError.reason}
          onClose={() => setFileErrors((p) => p.slice(1))}
        />
      ) : null}
      </div>
    </SettingsProvider>
  );
});

UsfmShell.displayName = "UsfmShell";
