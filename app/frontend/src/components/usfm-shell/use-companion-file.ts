import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CompanionFileKind, UsfmShellCompanionFile, UsfmShellFileEntry, UsfmShellHost } from "./host.js";

/** How one kind of companion file is read and written. Must be a constant. */
export interface CompanionFormat<T> {
  readonly kind: CompanionFileKind;
  /** Name in messages for one that has no file yet. */
  readonly newName: string;
  readonly empty: T;
  /** Throws an error with the reason if the text is not of this kind. */
  readonly parse: (content: string) => T;
  readonly serialize: (value: T) => string;
}

export interface CompanionFileState<T> {
  /** Changes whenever another file takes this one's place. */
  readonly id: number;
  /** `null` for a new one that has not been saved yet. */
  readonly file: { readonly path: string; readonly name: string } | null;
  /** The folder's own file, loaded without the user asking. It goes away with the folder. */
  readonly fromFolder: boolean;
  readonly value: T;
  /** The text of the file as it was last loaded or saved. */
  readonly savedText: string;
}

export interface UseCompanionFileOptions<T> {
  readonly format: CompanionFormat<T>;
  readonly host: UsfmShellHost;
  /** Changes when the user may have switched folders. */
  readonly folderRevision: number;
  /**
   * Ask what to do with unsaved changes that are about to be lost. `folderPath` is where to
   * suggest saving a new file. Resolves to false when the user wants to keep the current one.
   */
  readonly confirmReplace: (reason: "load" | "folder", folderPath: string) => Promise<boolean>;
  readonly onLoadError: (reason: string) => void;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The shell's companion file of one kind, such as its character palette. Kept here, not in the
 * panel, so it survives switching panels.
 */
export function useCompanionFile<T>(options: UseCompanionFileOptions<T>) {
  const { format, host, folderRevision } = options;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [loaded, setLoadedState] = useState<CompanionFileState<T> | null>(null);
  const loadedRef = useRef(loaded);
  const [folderFiles, setFolderFiles] = useState<readonly UsfmShellFileEntry[]>([]);
  const nextIdRef = useRef(1);
  const folderRef = useRef<string | null>(null);
  const dialogOpenRef = useRef(false);

  const setLoaded = useCallback((next: CompanionFileState<T> | null) => {
    loadedRef.current = next;
    setLoadedState(next);
  }, []);

  const isDirty = useCallback(
    (state: CompanionFileState<T> | null) => state != null && format.serialize(state.value) !== state.savedText,
    [format],
  );

  const showFile = useCallback(
    (file: UsfmShellCompanionFile, value: T, fromFolder: boolean) => {
      setLoaded({
        id: nextIdRef.current++,
        file: { path: file.path, name: file.name },
        fromFolder,
        value,
        savedText: format.serialize(value),
      });
    },
    [format, setLoaded],
  );

  /** Only one system dialog at a time. */
  const withDialog = useCallback(async <T,>(open: () => Promise<T | null>): Promise<T | null> => {
    if (dialogOpenRef.current) return null;
    dialogOpenRef.current = true;
    try {
      return await open();
    } finally {
      dialogOpenRef.current = false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const found = await host.listFolderCompanions(format.kind);
      if (cancelled) return;
      setFolderFiles(found.files);
      // Opening the same folder again is not a change of folder.
      if (found.folderPath === folderRef.current) return;

      // The user came to the folder of the file that is open: keep it, with any changes.
      const open = loadedRef.current;
      if (open?.file && found.files.length === 1 && found.files[0]!.id === open.file.path) {
        folderRef.current = found.folderPath;
        setLoaded({ ...open, fromFolder: true });
        return;
      }

      // With several, the user picks one in the panel.
      let own: { file: UsfmShellCompanionFile; value: T } | null = null;
      let problem = found.error;
      if (found.files.length === 1) {
        try {
          const file = await host.readCompanion(format.kind, found.files[0]!.id);
          own = { file, value: format.parse(file.content) };
        } catch (error) {
          problem = errorText(error);
        }
        if (cancelled) return;
      }
      const previousFolder = folderRef.current ?? "";
      folderRef.current = found.folderPath;
      if (problem) optionsRef.current.onLoadError(problem);

      const current = loadedRef.current;
      if (!own && !current?.fromFolder) return;
      if (isDirty(current) && !(await optionsRef.current.confirmReplace("folder", previousFolder))) {
        // The user chose to keep it, so from now on it is theirs rather than the old folder's.
        const kept = loadedRef.current;
        if (kept) setLoaded({ ...kept, fromFolder: false });
        return;
      }
      if (cancelled) return;
      if (own) showFile(own.file, own.value, true);
      else setLoaded(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [format, host, folderRevision, isDirty, setLoaded, showFile]);

  /** Start an empty one. Only offered when there is none. */
  const create = useCallback((): number => {
    const id = nextIdRef.current++;
    setLoaded({
      id,
      file: null,
      fromFolder: false,
      value: format.empty,
      savedText: format.serialize(format.empty),
    });
    return id;
  }, [format, setLoaded]);

  const loadFrom = useCallback(
    async (read: () => Promise<UsfmShellCompanionFile | null>) => {
      try {
        const file = await read();
        if (!file) return;
        const value = format.parse(file.content);
        if (
          isDirty(loadedRef.current) &&
          !(await optionsRef.current.confirmReplace("load", folderRef.current ?? ""))
        ) {
          return;
        }
        showFile(file, value, false);
      } catch (error) {
        optionsRef.current.onLoadError(errorText(error));
      }
    },
    [format, isDirty, showFile],
  );

  /** Load a file that the user picks in the system's dialog, from any folder. */
  const load = useCallback(
    () => loadFrom(() => withDialog(() => host.pickCompanion(format.kind))),
    [format, host, loadFrom, withDialog],
  );

  /** Load one of `folderFiles`. */
  const loadFolderFile = useCallback(
    async (path: string) => {
      if (path !== loadedRef.current?.file?.path) await loadFrom(() => host.readCompanion(format.kind, path));
    },
    [format, host, loadFrom],
  );

  const edit = useCallback(
    (change: (value: T) => T) => {
      const current = loadedRef.current;
      if (current) setLoaded({ ...current, value: change(current.value) });
    },
    [setLoaded],
  );

  /** Resolves to false when the user cancels the dialog. Rejects when writing fails. */
  const saveAs = useCallback(
    async (folderPath?: string): Promise<boolean> => {
      const saving = loadedRef.current;
      if (!saving) return true;
      const content = format.serialize(saving.value);
      const file = await withDialog(() =>
        host.saveCompanionAs({
          kind: format.kind,
          currentPath: saving.file?.path ?? "",
          folderPath: folderPath ?? folderRef.current ?? "",
          content,
        }),
      );
      if (!file) return false;
      const current = loadedRef.current;
      if (current?.id === saving.id) {
        setLoaded({
          ...current,
          file: { path: file.path, name: file.name },
          fromFolder: current.fromFolder && file.path === current.file?.path,
          savedText: content,
        });
      }
      // The new file may be in the open folder.
      const found = await host.listFolderCompanions(format.kind).catch(() => null);
      if (found && found.folderPath === folderRef.current) setFolderFiles(found.files);
      return true;
    },
    [format, host, setLoaded, withDialog],
  );

  const save = useCallback(
    async (folderPath?: string): Promise<boolean> => {
      const saving = loadedRef.current;
      if (!saving) return true;
      if (!saving.file) return saveAs(folderPath);
      const content = format.serialize(saving.value);
      await host.saveCompanion(saving.file.path, content);
      // It may have been edited while it was being written.
      const current = loadedRef.current;
      if (current?.id === saving.id) setLoaded({ ...current, savedText: content });
      return true;
    },
    [format, host, saveAs, setLoaded],
  );

  const hasUnsavedChanges = useCallback(() => isDirty(loadedRef.current), [isDirty]);
  const displayName = useCallback(() => loadedRef.current?.file?.name ?? format.newName, [format]);

  const dirty = useMemo(() => isDirty(loaded), [isDirty, loaded]);

  return {
    /** `null` when none is loaded. */
    current: loaded,
    /** The files of this kind in the open folder. */
    folderFiles,
    value: loaded?.value ?? format.empty,
    dirty,
    create,
    load,
    loadFolderFile,
    edit,
    save,
    saveAs,
    hasUnsavedChanges,
    displayName,
  };
}
