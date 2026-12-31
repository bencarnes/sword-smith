package files

import (
	"fmt"
	"os"
	"path/filepath"
	"unicode/utf8"
)

// PaletteFileName is the name of a folder's own character palette.
const PaletteFileName = "characterpalette.txt"

// AllowPalette lets ReadPalette and WritePalette use path. Palettes are plain text
// files, so they cannot be told apart by name. Call this only for a file that the
// user chose in a dialog, or for the palette of the current folder.
func (s *Service) AllowPalette(path string) error {
	if IsUsfmPath(path) || IsSessionPath(path) {
		return fmt.Errorf("%s cannot be used as a character palette", filepath.Base(path))
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.palettes[filepath.Clean(path)] = true
	return nil
}

func (s *Service) checkPalette(path string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.palettes[filepath.Clean(path)] {
		return fmt.Errorf("access denied: not an open character palette: %s", path)
	}
	return nil
}

// ReadPalette returns the text of a palette allowed by AllowPalette. It must be UTF-8.
func (s *Service) ReadPalette(path string) (string, error) {
	if err := s.checkPalette(path); err != nil {
		return "", err
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	if !utf8.Valid(raw) {
		return "", ErrNotUTF8
	}
	return string(raw), nil
}

// WritePalette writes a palette allowed by AllowPalette.
func (s *Service) WritePalette(path string, content string) error {
	if err := s.checkPalette(path); err != nil {
		return err
	}
	return os.WriteFile(path, []byte(content), 0o644)
}
