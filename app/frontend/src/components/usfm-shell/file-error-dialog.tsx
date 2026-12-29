export interface FileErrorDialogProps {
  readonly title: string;
  readonly message: string;
  /** Why it failed, as reported by the host. */
  readonly reason: string;
  readonly onClose: () => void;
}

/** Tells the user that a file could not be opened or saved, and why. */
export function FileErrorDialog({ title, message, reason, onClose }: FileErrorDialogProps) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" role="presentation">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="file-error-dialog-title"
        aria-describedby="file-error-dialog-message"
        className="w-full max-w-md rounded-lg border border-gray-300 bg-white p-5 shadow-lg dark:border-gray-600 dark:bg-gray-900"
        data-testid="file-error-dialog"
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <h2 id="file-error-dialog-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
          {title}
        </h2>
        <div id="file-error-dialog-message" className="mt-2 text-sm text-gray-700 dark:text-gray-300">
          <p>{message}</p>
          <p className="mt-2 break-words text-red-700 dark:text-red-400">{reason}</p>
        </div>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            autoFocus
            className="rounded border border-blue-700 bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 dark:border-blue-500 dark:bg-blue-500 dark:hover:bg-blue-600"
            onClick={onClose}
            data-testid="file-error-close"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
