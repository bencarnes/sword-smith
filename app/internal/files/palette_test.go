package files

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestPaletteAccess(t *testing.T) {
	s := NewService()
	dir := t.TempDir()
	path := filepath.Join(dir, "chars.txt")
	if err := os.WriteFile(path, []byte("é ʼ"), 0o644); err != nil {
		t.Fatal(err)
	}

	if _, err := s.ReadPalette(path); err == nil {
		t.Error("read a file the user did not choose")
	}
	if err := s.WritePalette(path, "x"); err == nil {
		t.Error("wrote a file the user did not choose")
	}

	if err := s.AllowPalette(path); err != nil {
		t.Fatal(err)
	}
	if got, err := s.ReadPalette(path); err != nil || got != "é ʼ" {
		t.Errorf("read %q, %v", got, err)
	}
	if err := s.WritePalette(path, "ñ"); err != nil {
		t.Error(err)
	}
	if got, _ := os.ReadFile(path); string(got) != "ñ" {
		t.Errorf("file holds %q", got)
	}

	// Choosing one file allows neither its neighbors nor the general file functions.
	if err := s.WritePalette(filepath.Join(dir, "other.txt"), "x"); err == nil {
		t.Error("wrote a neighboring file")
	}
	if _, err := s.Read(path); !errors.Is(err, ErrAccessDenied) {
		t.Errorf("Read: %v, want access denied", err)
	}
	for _, name := range []string{"GEN.usfm", SessionFileName} {
		if err := s.AllowPalette(filepath.Join(dir, name)); err == nil {
			t.Errorf("allowed %s as a palette", name)
		}
	}
}

func TestReadPaletteRefusesOtherEncodings(t *testing.T) {
	s := NewService()
	path := filepath.Join(t.TempDir(), "chars.txt")
	if err := os.WriteFile(path, []byte{0xe9, ' ', 0xf1}, 0o644); err != nil { // é ñ in Windows-1252
		t.Fatal(err)
	}
	if err := s.AllowPalette(path); err != nil {
		t.Fatal(err)
	}
	if _, err := s.ReadPalette(path); !errors.Is(err, ErrNotUTF8) {
		t.Errorf("got %v, want ErrNotUTF8", err)
	}
}
