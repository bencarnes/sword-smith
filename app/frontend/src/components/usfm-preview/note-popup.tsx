import { useEffect, useLayoutEffect, useRef, useState } from "react";

export interface HoveredNote {
  /** The note's rendered content. Already escaped by the preview renderer. */
  readonly html: string;
  /** Where the note's symbol is in the window. */
  readonly anchor: DOMRect;
}

/** The note whose symbol contains `target`, or null when it is not on a note or the note is empty. */
export function noteAtTarget(target: EventTarget | null): HoveredNote | null {
  const note = target instanceof Element ? target.closest(".usfm-note") : null;
  const body = note?.querySelector(".usfm-note-body");
  if (!note || !body?.textContent?.trim()) return null;
  return { html: body.innerHTML, anchor: note.getBoundingClientRect() };
}

export interface NotePopupProps {
  readonly note: HoveredNote;
  readonly onDismiss: () => void;
}

/**
 * Shows the text of a footnote or cross-reference next to its symbol. It lives
 * outside the rendered chapters, because those clip anything that sticks out
 * (`content-visibility` in styles.css).
 */
export function NotePopup({ note, onDismiss }: NotePopupProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: note.anchor.bottom, left: note.anchor.left });

  // Below the symbol, or above it when there is no room; always inside the window.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const gap = 4;
    const below = note.anchor.bottom + gap;
    const fitsBelow = below + height + gap <= window.innerHeight;
    setPos({
      top: fitsBelow ? below : Math.max(gap, note.anchor.top - height - gap),
      left: Math.max(gap, Math.min(note.anchor.left, window.innerWidth - width - gap)),
    });
  }, [note]);

  // The symbol moves away from the popup when anything scrolls.
  useEffect(() => {
    window.addEventListener("scroll", onDismiss, true);
    window.addEventListener("resize", onDismiss);
    return () => {
      window.removeEventListener("scroll", onDismiss, true);
      window.removeEventListener("resize", onDismiss);
    };
  }, [onDismiss]);

  return (
    <div
      ref={ref}
      role="tooltip"
      className="usfm-note-popup"
      style={pos}
      data-testid="usfm-note-popup"
      dangerouslySetInnerHTML={{ __html: note.html }}
    />
  );
}
