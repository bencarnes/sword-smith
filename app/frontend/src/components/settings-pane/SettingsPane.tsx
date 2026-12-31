import { useId } from "react";
import { useSettings } from "./settings-context.js";
import { UI_THEME_OPTIONS } from "./settings-model.js";

export interface SettingsPaneProps {
  readonly className?: string;
}

/**
 * A workspace pane for editing application settings. Exposes the color theme as a set of radio
 * options, and the name for review comments. Reads and writes the settings store directly via {@link useSettings}, so it must be
 * rendered within a `SettingsProvider`.
 */
export function SettingsPane({ className }: SettingsPaneProps) {
  const { settings, setTheme, setReviewerName } = useSettings();
  const themeGroupName = useId();
  const reviewerNameId = useId();

  return (
    <div
      className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-white dark:bg-gray-900 ${className ?? ""}`}
      data-testid="settings-pane"
    >
      <div className="mx-auto w-full max-w-2xl px-6 py-6">
        <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Settings</h1>

        <section className="mt-6" aria-labelledby={`${themeGroupName}-label`}>
          <h2 id={`${themeGroupName}-label`} className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Theme
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Choose how SwordSmith looks.</p>

          <div role="radiogroup" aria-labelledby={`${themeGroupName}-label`} className="mt-3 flex flex-col gap-2">
            {UI_THEME_OPTIONS.map((opt) => {
              const selected = opt.value === settings.theme;
              return (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-start gap-3 rounded border px-3 py-2 ${
                    selected
                      ? "border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-950/40"
                      : "border-gray-300 hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-800"
                  }`}
                  data-testid={`settings-theme-option-${opt.value}`}
                >
                  <input
                    type="radio"
                    name={themeGroupName}
                    value={opt.value}
                    checked={selected}
                    onChange={() => setTheme(opt.value)}
                    className="mt-0.5"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{opt.label}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">{opt.description}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        <section className="mt-6">
          <label htmlFor={reviewerNameId} className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            Your name in reviews
          </label>
          <p id={`${reviewerNameId}-help`} className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Added to the comments you write from now on, and saved in the review file. Leave it empty to add no name.
          </p>
          <input
            id={reviewerNameId}
            aria-describedby={`${reviewerNameId}-help`}
            value={settings.reviewerName ?? ""}
            onChange={(e) => setReviewerName(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            className="mt-3 w-full max-w-sm rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            data-testid="settings-reviewer-name"
          />
        </section>
      </div>
    </div>
  );
}
