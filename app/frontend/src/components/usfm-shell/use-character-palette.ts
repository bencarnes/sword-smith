import { useCallback, useEffect, useRef, useState } from "react";
import {
  parsePalette,
  serializePalette,
  type PaletteCharacters,
} from "../character-palette/palette-model.js";
import type { UsfmShellFileEntry, UsfmShellHost, UsfmShellPaletteFile } from "./host.js";

export interface CharacterPaletteState {
  /** Changes whenever another palette takes this one's place. */
  readonly id: number;
  /** `null` for a new palette that has not been saved yet. */
  readonly file: { readonly path: string; readonly name: string } | null;
  /** The folder's own palette, loaded without the user asking. It goes away with the folder. */
  readonly fromFolder: boolean;
  readonly characters: PaletteCharacters;
  /** The text of the file as it was last loaded or saved. */
  readonly savedText: string;
}

export interface UseCharacterPaletteOptions {
  readonly host: UsfmShellHost;
  /** Changes when the user may have switched folders. */
  readonly folderRevision: number;
  /**
   * Ask what to do with unsaved changes that are about to be lost. `folderPath` is where to
   * suggest saving a new palette. Resolves to false when the user wants to keep the palette.
   */
  readonly confirmReplace: (reason: "load" | "folder", folderPath: string) => Promise<boolean>;
  readonly onLoadError: (reason: string) => void;
}

const NO_CHARACTERS: PaletteCharacters = [];

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isDirty(palette: CharacterPaletteState | null): boolean {
  return palette != null && serializePalette(palette.characters) !== palette.savedText;
}

/** The shell's character palette. Kept here, not in the panel, so it survives switching panels. */
export function useCharacterPalette(options: UseCharacterPaletteOptions) {
  const { host, folderRevision } = options;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [palette, setPaletteState] = useState<CharacterPaletteState | null>(null);
  const paletteRef = useRef(palette);
  const [folderFiles, setFolderFiles] = useState<readonly UsfmShellFileEntry[]>([]);
  const nextIdRef = useRef(1);
  const folderRef = useRef<string | null>(null);
  const dialogOpenRef = useRef(false);

  const setPalette = useCallback((next: CharacterPaletteState | null) => {
    paletteRef.current = next;
    setPaletteState(next);
  }, []);

  const showFile = useCallback(
    (file: UsfmShellPaletteFile, characters: PaletteCharacters, fromFolder: boolean) => {
      setPalette({
        id: nextIdRef.current++,
        file: { path: file.path, name: file.name },
        fromFolder,
        characters,
        savedText: serializePalette(characters),
      });
    },
    [setPalette],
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
      const found = await host.listFolderPalettes();
      if (cancelled) return;
      setFolderFiles(found.files);
      // Opening the same folder again is not a change of folder.
      if (found.folderPath === folderRef.current) return;

      // With several, the user picks one in the panel.
      let own: { file: UsfmShellPaletteFile; characters: PaletteCharacters } | null = null;
      let problem = found.error;
      if (found.files.length === 1) {
        try {
          const file = await host.readPalette(found.files[0]!.id);
          own = { file, characters: parsePalette(file.content) };
        } catch (error) {
          problem = errorText(error);
        }
        if (cancelled) return;
      }
      const previousFolder = folderRef.current ?? "";
      folderRef.current = found.folderPath;
      if (problem) optionsRef.current.onLoadError(problem);

      const current = paletteRef.current;
      if (!own && !current?.fromFolder) return;
      if (isDirty(current) && !(await optionsRef.current.confirmReplace("folder", previousFolder))) {
        // The user chose to keep it, so from now on it is theirs rather than the old folder's.
        const kept = paletteRef.current;
        if (kept) setPalette({ ...kept, fromFolder: false });
        return;
      }
      if (cancelled) return;
      if (own) showFile(own.file, own.characters, true);
      else setPalette(null);
    })();
    return () => {
      cancelled = true;
    };
  }, [host, folderRevision, setPalette, showFile]);

  /** Start an empty palette. Only offered when there is none. */
  const create = useCallback((): number => {
    const id = nextIdRef.current++;
    setPalette({
      id,
      file: null,
      fromFolder: false,
      characters: NO_CHARACTERS,
      savedText: serializePalette(NO_CHARACTERS),
    });
    return id;
  }, [setPalette]);

  const loadFrom = useCallback(
    async (read: () => Promise<UsfmShellPaletteFile | null>) => {
      try {
        const file = await read();
        if (!file) return;
        const characters = parsePalette(file.content);
        if (
          isDirty(paletteRef.current) &&
          !(await optionsRef.current.confirmReplace("load", folderRef.current ?? ""))
        ) {
          return;
        }
        showFile(file, characters, false);
      } catch (error) {
        optionsRef.current.onLoadError(errorText(error));
      }
    },
    [showFile],
  );

  /** Load a palette that the user picks in the system's dialog, from any folder. */
  const load = useCallback(
    () => loadFrom(() => withDialog(() => host.pickPalette())),
    [host, loadFrom, withDialog],
  );

  /** Load one of `folderFiles`. */
  const loadFolderFile = useCallback(
    async (path: string) => {
      if (path !== paletteRef.current?.file?.path) await loadFrom(() => host.readPalette(path));
    },
    [host, loadFrom],
  );

  const edit = useCallback(
    (change: (characters: PaletteCharacters) => PaletteCharacters) => {
      const current = paletteRef.current;
      if (current) setPalette({ ...current, characters: change(current.characters) });
    },
    [setPalette],
  );

  /** Resolves to false when the user cancels the dialog. Rejects when writing fails. */
  const saveAs = useCallback(
    async (folderPath?: string): Promise<boolean> => {
      const saving = paletteRef.current;
      if (!saving) return true;
      const content = serializePalette(saving.characters);
      const file = await withDialog(() =>
        host.savePaletteAs({
          currentPath: saving.file?.path ?? "",
          folderPath: folderPath ?? folderRef.current ?? "",
          content,
        }),
      );
      if (!file) return false;
      const current = paletteRef.current;
      if (current?.id === saving.id) {
        setPalette({
          ...current,
          file: { path: file.path, name: file.name },
          fromFolder: current.fromFolder && file.path === current.file?.path,
          savedText: content,
        });
      }
      // The new file may be in the open folder.
      const found = await host.listFolderPalettes().catch(() => null);
      if (found && found.folderPath === folderRef.current) setFolderFiles(found.files);
      return true;
    },
    [host, setPalette, withDialog],
  );

  const save = useCallback(
    async (folderPath?: string): Promise<boolean> => {
      const saving = paletteRef.current;
      if (!saving) return true;
      if (!saving.file) return saveAs(folderPath);
      const content = serializePalette(saving.characters);
      await host.savePalette(saving.file.path, content);
      // It may have been edited while it was being written.
      const current = paletteRef.current;
      if (current?.id === saving.id) setPalette({ ...current, savedText: content });
      return true;
    },
    [host, saveAs, setPalette],
  );

  const hasUnsavedChanges = useCallback(() => isDirty(paletteRef.current), []);
  const displayName = useCallback(() => paletteRef.current?.file?.name ?? "the new character palette", []);

  return {
    palette,
    /** The palettes in the open folder. */
    folderFiles,
    characters: palette?.characters ?? NO_CHARACTERS,
    dirty: isDirty(palette),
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
