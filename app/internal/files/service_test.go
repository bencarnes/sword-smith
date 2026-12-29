package files

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestServiceReadPickerHeaderStopsBeforeChapter(t *testing.T) {
	dir := t.TempDir()
	svc := NewService()
	usfmPath := filepath.Join(dir, "GEN.usfm")
	content := "\\id GEN\n\\toc3 Gen\n\\c 1\n\\p\n\\v 1 Hello world."
	if err := svc.Write(usfmPath, []byte(content)); err != nil {
		t.Fatalf("write usfm: %v", err)
	}

	header, err := svc.ReadPickerHeader(usfmPath)
	if err != nil {
		t.Fatalf("read picker header: %v", err)
	}
	if header != "\\id GEN\n\\toc3 Gen" {
		t.Fatalf("header = %q", header)
	}
	if strings.Contains(header, "Hello") {
		t.Fatalf("chapter body leaked into header: %q", header)
	}
}

func TestServiceReadWriteAllowlist(t *testing.T) {
	dir := t.TempDir()
	svc := NewService()

	usfmPath := filepath.Join(dir, "GEN.usfm")
	sessionPath := filepath.Join(dir, SessionFileName)
	deniedPath := filepath.Join(dir, "secrets.txt")

	if err := svc.Write(usfmPath, []byte("\\id GEN")); err != nil {
		t.Fatalf("write usfm: %v", err)
	}
	if err := svc.Write(sessionPath, []byte("{}")); err != nil {
		t.Fatalf("write session: %v", err)
	}
	if err := svc.Write(deniedPath, []byte("nope")); err == nil {
		t.Fatal("expected write to denied path to fail")
	}

	raw, err := svc.Read(usfmPath)
	if err != nil || string(raw) != "\\id GEN" {
		t.Fatalf("read usfm: %v (%q)", err, raw)
	}
	if _, err := svc.Read(deniedPath); err == nil {
		t.Fatal("expected read of denied path to fail")
	}

	if _, err := os.Stat(usfmPath); err != nil {
		t.Fatalf("usfm file missing: %v", err)
	}
}

func TestServiceReadRequiresUTF8(t *testing.T) {
	dir := t.TempDir()
	svc := NewService()

	tests := []struct {
		name    string
		content string
		wantErr error
	}{
		{"ascii", "\\id GEN", nil},
		{"utf8", "\\id GEN Génesis 创世记", nil},
		{"utf8-bom", "\xef\xbb\xbf\\id GEN Génesis", nil},
		{"windows-1252", "\\id GEN G\xe9nesis", ErrNotUTF8},
		{"utf16", "\xff\xfe\\\x00i\x00d\x00", ErrNotUTF8},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			path := filepath.Join(dir, tt.name+".usfm")
			if err := os.WriteFile(path, []byte(tt.content), 0o644); err != nil {
				t.Fatal(err)
			}
			raw, err := svc.Read(path)
			if !errors.Is(err, tt.wantErr) {
				t.Fatalf("err = %v, want %v", err, tt.wantErr)
			}
			if tt.wantErr == nil && string(raw) != tt.content {
				t.Fatalf("content changed: %q", raw)
			}
		})
	}
}
