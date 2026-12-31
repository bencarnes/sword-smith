import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  addCharacters,
  characterCodes,
  characterLabel,
  moveCharacter,
  removeCharacter,
  type PaletteCharacters,
} from "./palette-model.js";

export interface CharacterPaletteProps {
  /** `null` when no palette is loaded. `id` changes when another palette takes its place. */
  readonly palette: { readonly id: number; readonly name: string; readonly path?: string } | null;
  /** The palettes in the open folder. Offered as a list when there are several. */
  readonly folderFiles: readonly { readonly id: string; readonly name: string }[];
  readonly characters: PaletteCharacters;
  readonly dirty: boolean;
  /** Insert into the active editor; `null` when there is no editor to insert into. */
  readonly onInsert: ((character: string) => void) | null;
  /** Start an empty palette and return its id. */
  readonly onNew: () => number;
  readonly onLoad: () => void;
  readonly onLoadFolderFile: (id: string) => void;
  readonly onSave: () => void;
  readonly onSaveAs: () => void;
  readonly onEdit: (change: (characters: PaletteCharacters) => PaletteCharacters) => void;
}

const DRAG_THRESHOLD_PX = 5;

const buttonClass =
  "rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-800 hover:bg-gray-50 disabled:opacity-50 disabled:hover:bg-white dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700 dark:disabled:hover:bg-gray-800";

/** Sidebar panel with a grid of characters to insert into the active editor. */
export function CharacterPalette({
  palette,
  folderFiles,
  characters,
  dirty,
  onInsert,
  onNew,
  onLoad,
  onLoadFolderFile,
  onSave,
  onSaveAs,
  onEdit,
}: CharacterPaletteProps) {
  // Tied to the palette, so that loading another one leaves editing.
  const [editingId, setEditingId] = useState<number | null>(null);
  const editing = palette != null && editingId === palette.id;
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [newCharacters, setNewCharacters] = useState("");
  const gridRef = useRef<HTMLDivElement>(null);
  const stopDragRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopDragRef.current?.(), []);
  useEffect(() => setSelectedIndex(null), [editing, palette?.id]);

  const folderList =
    folderFiles.length > 1 ? (
      <div className="flex shrink-0 flex-col gap-1 border-b border-gray-200 px-3 py-2 dark:border-gray-700">
        <p className="text-xs text-gray-600 dark:text-gray-400">Palettes in this folder:</p>
        <ul className="max-h-32 overflow-y-auto" data-testid="character-palette-folder-list">
          {folderFiles.map((file) => {
            const current = file.id === palette?.path;
            return (
              <li key={file.id}>
                <button
                  type="button"
                  aria-current={current || undefined}
                  title={file.id}
                  onClick={() => onLoadFolderFile(file.id)}
                  className={`w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-gray-100 dark:hover:bg-gray-700 ${
                    current ? "font-semibold" : ""
                  }`}
                >
                  {file.name}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ) : null;

  if (!palette) {
    return (
      <div className="flex min-h-0 flex-1 flex-col text-sm" data-testid="character-palette">
        {folderList}
        <p className="p-3 text-gray-600 dark:text-gray-400">No character palette is loaded.</p>
        <div className="flex flex-wrap gap-2 px-3">
          <button type="button" className={buttonClass} onClick={onLoad} data-testid="character-palette-load">
            Load…
          </button>
          <button
            type="button"
            className={buttonClass}
            onClick={() => setEditingId(onNew())}
            data-testid="character-palette-new"
          >
            New
          </button>
        </div>
      </div>
    );
  }

  const selected = selectedIndex != null && selectedIndex < characters.length ? selectedIndex : null;

  const move = (from: number, to: number) => {
    if (to < 0 || to >= characters.length) return;
    onEdit((current) => moveCharacter(current, from, to));
    setSelectedIndex(to);
  };

  const remove = (index: number) => {
    onEdit((current) => removeCharacter(current, index));
    setSelectedIndex(null);
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    onEdit((current) => addCharacters(current, newCharacters));
    setNewCharacters("");
  };

  // Pointer-based like the tab drag: HTML5 drag and drop does not work in every webview.
  const beginDrag = (e: ReactPointerEvent, from: number) => {
    if (e.button !== 0) return;
    stopDragRef.current?.();
    const { clientX: startX, clientY: startY } = e;
    let started = false;
    let target: number | null = null;
    const onMove = (ev: PointerEvent) => {
      if (!started && Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD_PX) return;
      started = true;
      const cell = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest<HTMLElement>("[data-palette-index]");
      target = cell && gridRef.current?.contains(cell) ? Number(cell.dataset.paletteIndex) : null;
      setDropIndex(target);
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stop);
      stopDragRef.current = null;
      setDropIndex(null);
    };
    const onUp = () => {
      stop();
      if (started && target != null && target !== from) move(from, target);
    };
    stopDragRef.current = stop;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="character-palette">
      {folderList}
      <div className="flex items-center gap-2 border-b border-gray-200 px-3 py-2 dark:border-gray-700">
        <div
          className={`min-w-0 flex-1 truncate text-sm ${dirty ? "italic" : ""}`}
          title={palette.path ?? palette.name}
          data-testid="character-palette-name"
        >
          {palette.name}
          {dirty ? (
            <span role="img" aria-label="Unsaved changes" title="Unsaved changes">
              {" "}
              ●
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className={buttonClass}
          aria-pressed={editing}
          onClick={() => setEditingId(editing ? null : palette.id)}
          data-testid="character-palette-edit"
        >
          {editing ? "Done" : "Edit"}
        </button>
      </div>

      {editing ? (
        <div className="flex flex-col gap-2 border-b border-gray-200 px-3 py-2 dark:border-gray-700">
          <form className="flex gap-2" onSubmit={add}>
            <input
              value={newCharacters}
              onChange={(e) => setNewCharacters(e.target.value)}
              aria-label="Characters to add"
              placeholder="Separate with spaces"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-sm dark:border-gray-600 dark:bg-gray-800"
              data-testid="character-palette-add-input"
            />
            <button type="submit" className={buttonClass} disabled={newCharacters.trim() === ""}>
              Add
            </button>
          </form>
          <div className="flex gap-2">
            <button
              type="button"
              className={buttonClass}
              aria-label="Move earlier"
              title="Move earlier"
              disabled={selected == null || selected === 0}
              onClick={() => move(selected!, selected! - 1)}
            >
              ←
            </button>
            <button
              type="button"
              className={buttonClass}
              aria-label="Move later"
              title="Move later"
              disabled={selected == null || selected === characters.length - 1}
              onClick={() => move(selected!, selected! + 1)}
            >
              →
            </button>
            <button
              type="button"
              className={buttonClass}
              disabled={selected == null}
              onClick={() => remove(selected!)}
            >
              Remove
            </button>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            For a character you cannot type, add its code, such as U+00A0. Click a character to select it,
            or drag it to another place.
          </p>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {characters.length === 0 ? (
          <p className="text-sm text-gray-600 dark:text-gray-400">This palette is empty.</p>
        ) : (
          <div ref={gridRef} className="flex flex-wrap gap-1" data-testid="character-palette-grid">
            {characters.map((character, index) => {
              const label = characterLabel(character);
              const codes = characterCodes(character);
              return (
                <button
                  key={index}
                  type="button"
                  data-palette-index={index}
                  title={codes}
                  aria-label={`${character} ${codes}`}
                  aria-pressed={editing ? selected === index : undefined}
                  disabled={!editing && !onInsert}
                  // Keep the focus, and with it the visible cursor, in the editor.
                  onMouseDown={(e) => {
                    if (!editing) e.preventDefault();
                  }}
                  onPointerDown={editing ? (e) => beginDrag(e, index) : undefined}
                  onClick={() => (editing ? setSelectedIndex(index) : onInsert?.(character))}
                  onKeyDown={(e) => {
                    if (editing && e.key === "Delete") remove(index);
                  }}
                  className={`flex h-9 min-w-9 max-w-full select-none items-center justify-center rounded border px-1 disabled:opacity-40 ${
                    label.invisible ? "text-[10px]" : "text-lg"
                  } ${
                    editing && (dropIndex === index || selected === index)
                      ? "border-blue-600 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/50"
                      : "border-gray-300 hover:bg-gray-100 disabled:hover:bg-transparent dark:border-gray-600 dark:hover:bg-gray-700"
                  }`}
                >
                  <span className="truncate leading-normal">{label.text}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!editing && !onInsert && characters.length > 0 ? (
        <p className="px-3 pb-2 text-xs text-gray-500 dark:text-gray-400">
          Open a file in the editor to insert characters.
        </p>
      ) : null}

      <div className="flex shrink-0 flex-wrap gap-2 border-t border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
        <button type="button" className={buttonClass} onClick={onLoad} data-testid="character-palette-load">
          Load…
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={!dirty}
          onClick={onSave}
          data-testid="character-palette-save"
        >
          Save
        </button>
        <button type="button" className={buttonClass} onClick={onSaveAs} data-testid="character-palette-save-as">
          Save as…
        </button>
      </div>
    </div>
  );
}
