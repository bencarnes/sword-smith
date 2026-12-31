import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  EMPTY_PALETTE_TEXT,
  paletteCharacters,
  parsePalette,
  serializePalette,
  type PaletteText,
} from "../character-palette/palette-model.js";
import type { UsfmShellHost, UsfmShellPaletteFile } from "./host.js";

export interface CharacterPaletteState {
  /** Changes whenever another palette takes this one's place. */
  readonly id: number;
  /** `null` for a new palette that has not been saved yet. */
  readonly file: { readonly path: string; readonly name: string } | null;
  /** The folder's own palette, loaded without the user asking. It goes away with the folder. */
  readonly fromFolder: boolean;
  readonly text: PaletteText;
  /** `text` as it was last loaded or saved. */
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

function isDirty(palette: CharacterPaletteState | null): boolean {
  return palette != null && serializePalette(palette.text) !== palette.savedText;
}

/** The shell's character palette. Kept here, not in the panel, so it survives switching panels. */
export function useCharacterPalette(options: UseCharacterPaletteOptions) {
  const { host, folderRevision } = options;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const [palette, setPaletteState] = useState<CharacterPaletteState | null>(null);
  const paletteRef = useRef(palette);
  const nextIdRef = useRef(1);
  const folderRef = useRef<string | null>(null);
  const dialogOpenRef = useRef(false);

  const setPalette = useCallback((next: CharacterPaletteState | null) => {
    paletteRef.current = next;
    setPaletteState(next);
  }, []);

  const showFile = useCallback(
    (file: UsfmShellPaletteFile, fromFolder: boolean) => {
      const text = parsePalette(file.content);
      setPalette({
        id: nextIdRef.current++,
        file: { path: file.path, name: file.name },
        fromFolder,
        text,
        savedText: serializePalette(text),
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
      const found = await host.loadFolderPalette();
      // Opening the same folder again is not a change of folder.
      if (cancelled || found.folderPath === folderRef.current) return;
      const previousFolder = folderRef.current ?? "";
      folderRef.current = found.folderPath;
      if (found.error) optionsRef.current.onLoadError(found.error);

      const current = paletteRef.current;
      if (!found.file && !current?.fromFolder) return;
      if (isDirty(current) && !(await optionsRef.current.confirmReplace("folder", previousFolder))) {
        // The user chose to keep it, so from now on it is theirs rather than the old folder's.
        const kept = paletteRef.current;
        if (kept) setPalette({ ...kept, fromFolder: false });
        return;
      }
      if (cancelled) return;
      if (found.file) showFile(found.file, true);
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
      text: EMPTY_PALETTE_TEXT,
      savedText: serializePalette(EMPTY_PALETTE_TEXT),
    });
    return id;
  }, [setPalette]);

  const load = useCallback(async () => {
    try {
      const file = await withDialog(() => host.pickPalette());
      if (!file) return;
      if (
        isDirty(paletteRef.current) &&
        !(await optionsRef.current.confirmReplace("load", folderRef.current ?? ""))
      ) {
        return;
      }
      showFile(file, false);
    } catch (error) {
      optionsRef.current.onLoadError(error instanceof Error ? error.message : String(error));
    }
  }, [host, showFile, withDialog]);

  const edit = useCallback(
    (change: (text: PaletteText) => PaletteText) => {
      const current = paletteRef.current;
      if (current) setPalette({ ...current, text: change(current.text) });
    },
    [setPalette],
  );

  /** Resolves to false when the user cancels the dialog. Rejects when writing fails. */
  const saveAs = useCallback(
    async (folderPath?: string): Promise<boolean> => {
      const saving = paletteRef.current;
      if (!saving) return true;
      const content = serializePalette(saving.text);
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
      return true;
    },
    [host, setPalette, withDialog],
  );

  const save = useCallback(
    async (folderPath?: string): Promise<boolean> => {
      const saving = paletteRef.current;
      if (!saving) return true;
      if (!saving.file) return saveAs(folderPath);
      const content = serializePalette(saving.text);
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
  const characters = useMemo(() => (palette ? paletteCharacters(palette.text) : []), [palette]);

  return {
    palette,
    characters,
    dirty: isDirty(palette),
    create,
    load,
    edit,
    save,
    saveAs,
    hasUnsavedChanges,
    displayName,
  };
}
