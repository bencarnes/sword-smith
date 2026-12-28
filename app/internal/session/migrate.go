package session

import (
	"errors"
	"io/fs"
	"os"
	"path/filepath"
)

// The app was called BibleEdit before it was renamed to SwordSmith.
const (
	legacyDirName  = "BibleEdit"
	legacyFileName = "BibleEdit_Session.json"
)

// MigrateLegacy copies the session file saved under the app's old name to
// newPath, if newPath does not exist yet. The old file stays in place so older
// builds keep working. Having no old file is not an error.
//
// It reads the old file directly rather than through the file service, whose
// allowlist deliberately covers only the current session file name.
func MigrateLegacy(configDir, newPath string) error {
	if _, err := os.Stat(newPath); err == nil {
		return nil
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}

	raw, err := os.ReadFile(filepath.Join(configDir, legacyDirName, legacyFileName))
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}

	if err := os.MkdirAll(filepath.Dir(newPath), 0o755); err != nil {
		return err
	}
	// Write then rename, so an interrupted copy never looks like a session file.
	tmp := newPath + ".tmp"
	if err := os.WriteFile(tmp, raw, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, newPath)
}
