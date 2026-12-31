package files

import (
	"errors"
	"path/filepath"
	"strings"
)

// SessionFileName is the exact basename allowed for the application session file.
const SessionFileName = "SwordSmith_Session.json"

// PaletteExtension is the extension of character palette files.
const PaletteExtension = ".charpal"

// ErrAccessDenied is returned when a path is not one of the kinds of file the app uses.
var ErrAccessDenied = errors.New("access denied: path is not a USFM file, character palette or session file")

// IsUsfmPath reports whether path has a .usfm or .sfm extension (case-insensitive).
func IsUsfmPath(path string) bool {
	ext := strings.ToLower(filepath.Ext(path))
	return ext == ".usfm" || ext == ".sfm"
}

// IsPalettePath reports whether path has the extension of character palettes (case-insensitive).
func IsPalettePath(path string) bool {
	return strings.EqualFold(filepath.Ext(path), PaletteExtension)
}

// IsSessionPath reports whether path's basename is the session file.
func IsSessionPath(path string) bool {
	return filepath.Base(path) == SessionFileName
}

// AllowedForRead reports whether the Go file service may read path.
func AllowedForRead(path string) bool {
	return IsUsfmPath(path) || IsPalettePath(path) || IsSessionPath(path)
}

// AllowedForWrite reports whether the Go file service may write path.
func AllowedForWrite(path string) bool {
	return IsUsfmPath(path) || IsPalettePath(path) || IsSessionPath(path)
}
