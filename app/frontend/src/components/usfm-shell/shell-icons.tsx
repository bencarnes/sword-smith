import type { ReactNode } from "react";

/**
 * Small inline SVG icons used by {@link UsfmShell}'s sidebar / bottom-bar tabs.
 * Sized to fit a ~24px square button cell.
 */

const SIZE = 18;

function Svg({ children, label }: { readonly children: ReactNode; readonly label?: string }) {
  return (
    <svg
      width={SIZE}
      height={SIZE}
      viewBox="0 0 24 24"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="block"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

/** Document outline — file browser tab. */
export function DocIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <path d="M14 3v4h4" />
    </Svg>
  );
}

/** Magnifying glass — search tab. */
export function SearchIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <circle cx={10.5} cy={10.5} r={6.5} />
      <path d="m20 20-4.6-4.6" />
    </Svg>
  );
}

/** A Chinese and a Hebrew letter — character palette tab. */
export function CharactersIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="M7.5 2v2.5M2 4.5h11M10.5 4.5C9.5 9 6.5 12 2.5 14M4.5 4.5C5.5 8.5 7.7 11 10.2 12.4" />
      <path d="m13 12.5 8 9M20.5 12.5c0 2.5-.7 3.8-2.7 4.8M13.5 21.5c0-2.6.7-4 2.3-5.2" />
    </Svg>
  );
}

/** Bug — errors tab. */
export function BugIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <ellipse cx={12} cy={13} rx={5} ry={6} />
      <path d="M9 8c0-2 1.3-3 3-3s3 1 3 3" />
      <path d="M4 11h3M4 17h3M17 11h3M17 17h3M12 7v0M12 19v2" />
    </Svg>
  );
}

/** Gear — settings. */
export function GearIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <circle cx={12} cy={12} r={3} />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </Svg>
  );
}

/** Double chevron (left) — collapse sidebar. */
export function CollapseLeftIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="m13 6-6 6 6 6" />
      <path d="m19 6-6 6 6 6" />
    </Svg>
  );
}

/** Double chevron (right) — expand sidebar. */
export function ExpandRightIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="m5 6 6 6-6 6" />
      <path d="m11 6 6 6-6 6" />
    </Svg>
  );
}

/** Down chevron — collapse bottom bar. */
export function CollapseDownIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  );
}

/** Up chevron — expand bottom bar. */
export function ExpandUpIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="m6 15 6-6 6 6" />
    </Svg>
  );
}

/** Plus — open new folder. */
export function PlusIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

/** Document with an arrow going in — open a single file. */
export function OpenFileIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="M6 11V4a1 1 0 0 1 1-1h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-1" />
      <path d="M14 3v4h4" />
      <path d="M3 15h9M9 12l3 3-3 3" />
    </Svg>
  );
}

/** A speech balloon with quotation marks — review tab. */
export function QuoteBalloonIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="M5 3.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4.5v-4.5H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" />
      <path d="M10.5 7.5v2.8c0 1.3-.7 2-2 2.3M7.8 7.5h2.7v2.6H7.8zM16.2 7.5v2.8c0 1.3-.7 2-2 2.3M13.5 7.5h2.7v2.6h-2.7z" />
    </Svg>
  );
}

/** A list with a check mark — findings tab. */
export function FindingsIcon({ label }: { readonly label?: string }) {
  return (
    <Svg label={label}>
      <path d="m3 6 1.8 1.8L8 4.5M11.5 6H21M11.5 12H21M11.5 18H21M4 12h3M4 18h3" />
    </Svg>
  );
}
