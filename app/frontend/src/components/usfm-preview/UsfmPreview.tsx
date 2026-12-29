import { memo, useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import type { UsfmLanguageClient } from "../../language-service/protocol.js";
import { sharedStubLanguageClient } from "../../language-service/stub-client.js";
import { noteAtTarget, NotePopup, type HoveredNote } from "./note-popup.js";
import { applyPreviewHtml, type PreviewChunks } from "./preview-dom.js";

export interface UsfmPreviewProps {
  /** Raw USFM source to render. */
  value: string;
  /**
   * When set, render the language client's synced copy of this document
   * instead of shipping `value` to the client (which stays as the fallback,
   * e.g. when the document closes mid-request). Pass the id reported by the
   * co-mounted editor's `onDocumentIdChange`.
   */
  documentId?: string | null;
  /**
   * When true, a single USFM paragraph that contains multiple `\\v` milestones is split so
   * each verse appears on its own preview line.
   */
  versePerLine?: boolean;
  /**
   * Milliseconds to wait after the last `value` change before re-rendering the preview.
   * Use in split editor+preview layouts to avoid re-rendering on every keystroke.
   */
  updateDebounceMs?: number;
  /**
   * Language client whose `renderPreview` produces the HTML (e.g. the Go
   * engine in SwordSmith). Defaults to the inert stub client, which shows the escaped source.
   */
  languageClient?: UsfmLanguageClient;
  /**
   * Fired after freshly rendered HTML has been committed to the DOM (the
   * moment scroll positions may have been perturbed by the swap).
   */
  onRendered?: () => void;
  className?: string;
}

/**
 * Read-only preview of USFM as continuous scripture HTML (similar to a Bible app).
 * Pointing at a note's symbol shows the note's text.
 * Style the output via the `usfm-*` CSS class hooks (see `src/styles.css`).
 */
export const UsfmPreview = memo(function UsfmPreview({
  value,
  documentId,
  versePerLine = false,
  updateDebounceMs = 0,
  languageClient,
  onRendered,
  className,
}: UsfmPreviewProps) {
  const [renderValue, setRenderValue] = useState(value);
  const [html, setHtml] = useState("");
  const [hoveredNote, setHoveredNote] = useState<HoveredNote | null>(null);
  const dismissNote = useCallback(() => setHoveredNote(null), []);
  const generationRef = useRef(0);
  const hostRef = useRef<HTMLDivElement>(null);
  const chunksRef = useRef<PreviewChunks | null>(null);
  const onRenderedRef = useRef(onRendered);
  onRenderedRef.current = onRendered;

  // Apply fresh HTML to the host imperatively, reusing the DOM of unchanged
  // chapters (a full innerHTML swap restyles the entire book — seconds of
  // main-thread freeze for large books). React never touches the host's
  // children.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !html) return;
    chunksRef.current = applyPreviewHtml(host, html, chunksRef.current);
    setHoveredNote(null); // its symbol may be gone
    onRenderedRef.current?.();
  }, [html]);

  useEffect(() => {
    if (updateDebounceMs <= 0) {
      setRenderValue(value);
      return;
    }
    const timer = setTimeout(() => setRenderValue(value), updateDebounceMs);
    return () => clearTimeout(timer);
  }, [value, updateDebounceMs]);

  useEffect(() => {
    const client = languageClient ?? sharedStubLanguageClient();
    const generation = ++generationRef.current;
    const renderFromText = () => client.renderPreview(renderValue, { versePerLine });
    const rendering = documentId
      ? client
          .renderPreviewDocument(documentId, { versePerLine })
          .then((r) => r.html)
          // Document closed mid-request (e.g. the editor is remounting).
          .catch(() => renderFromText())
      : renderFromText();
    rendering
      .then((rendered) => {
        // Keep showing the previous preview if a newer render is already
        // underway (or the component re-rendered with different input).
        if (generation === generationRef.current) setHtml(rendered);
      })
      .catch(() => {
        // Client unavailable (e.g. backend restarting): keep the last HTML.
      });
  }, [renderValue, versePerLine, languageClient, documentId]);

  // Trusted HTML: renderPreview escapes all user-supplied text; it is
  // applied in the effect above, chunk-diffed against the previous render.
  return (
    <>
      <div
        ref={hostRef}
        className={`usfm-preview-root ${className ?? ""}`}
        onMouseOver={(e: MouseEvent) => setHoveredNote(noteAtTarget(e.target))}
        onMouseLeave={dismissNote}
      />
      {hoveredNote ? <NotePopup note={hoveredNote} onDismiss={dismissNote} /> : null}
    </>
  );
});
