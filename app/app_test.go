package main

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/usfm-tools/sword-smith/internal/session"
)

const (
	oldSession = `{"currentFolder":"/old","recentFolders":[{"path":"/old","label":"old"},{"path":"/older","label":"older"}],"settings":{"theme":"dark"}}`
	newSession = `{"currentFolder":"/new","recentFolders":[{"path":"/new","label":"new"}],"settings":{"theme":"light"}}`
)

func writeSession(t *testing.T, path, content string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}

func sessionPaths(configDir string) (oldPath, newPath string) {
	return filepath.Join(configDir, "BibleEdit", "BibleEdit_Session.json"),
		filepath.Join(configDir, "SwordSmith", "SwordSmith_Session.json")
}

func TestInitSessionMigratesBibleEditSession(t *testing.T) {
	dir := t.TempDir()
	oldPath, newPath := sessionPaths(dir)
	writeSession(t, oldPath, oldSession)

	app := NewApp()
	app.initSession(dir)

	if app.SessionPath() != newPath {
		t.Fatalf("session path = %q, want %q", app.SessionPath(), newPath)
	}
	if got := app.GetHostInfo().FolderPath; got != "/old" {
		t.Fatalf("current folder = %q, want /old", got)
	}
	if got := app.ListRecentFolders(); len(got) != 2 || got[0].Path != "/old" || got[1].Path != "/older" {
		t.Fatalf("recent folders = %+v", got)
	}
	if got := app.LoadSettings(); got == nil || got.Theme != "dark" {
		t.Fatalf("settings = %+v, want dark theme", got)
	}

	// Later changes go to the new file only.
	if err := app.OpenFolder(dir); err != nil {
		t.Fatal(err)
	}
	if raw, err := os.ReadFile(oldPath); err != nil || string(raw) != oldSession {
		t.Fatalf("old session changed: %v (%s)", err, raw)
	}
	restarted := NewApp()
	restarted.initSession(dir)
	if got := restarted.GetHostInfo().FolderPath; got != dir {
		t.Fatalf("current folder after restart = %q, want %q", got, dir)
	}
}

func TestInitSessionPrefersNewSession(t *testing.T) {
	dir := t.TempDir()
	oldPath, newPath := sessionPaths(dir)
	writeSession(t, oldPath, oldSession)
	writeSession(t, newPath, newSession)

	app := NewApp()
	app.initSession(dir)

	if got := app.GetHostInfo().FolderPath; got != "/new" {
		t.Fatalf("current folder = %q, want /new", got)
	}
	if raw, err := os.ReadFile(newPath); err != nil || string(raw) != newSession {
		t.Fatalf("new session changed: %v (%s)", err, raw)
	}
}

func TestInitSessionWithoutAnySession(t *testing.T) {
	dir := t.TempDir()

	app := NewApp()
	app.initSession(dir)

	if got := app.GetHostInfo().FolderPath; got != "" {
		t.Fatalf("current folder = %q, want none", got)
	}
	if app.LoadSettings() != nil {
		t.Fatal("expected default settings")
	}
	if entries, err := os.ReadDir(dir); err != nil || len(entries) != 0 {
		t.Fatalf("expected nothing to be created: %v %v", err, entries)
	}
}

func TestFileEntryFor(t *testing.T) {
	folder, elsewhere := t.TempDir(), t.TempDir()
	for _, path := range []string{filepath.Join(folder, "GEN.usfm"), filepath.Join(elsewhere, "GEN.usfm")} {
		if err := os.WriteFile(path, []byte("\\id GEN"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	inFolder := FileEntry{ID: filepath.Join(folder, "GEN.usfm"), Name: "GEN.usfm"}
	standalone := FileEntry{ID: filepath.Join(elsewhere, "GEN.usfm"), Name: "GEN.usfm"}

	app := NewApp()
	if got := app.fileEntryFor(standalone.ID); got != standalone {
		t.Errorf("no folder open: got %+v", got)
	}

	app.data.CurrentFolder = folder
	if got := app.fileEntryFor(standalone.ID); got != standalone {
		t.Errorf("file outside the folder: got %+v", got)
	}
	if got := app.fileEntryFor(inFolder.ID); got != inFolder {
		t.Errorf("file in the folder: got %+v", got)
	}

	// The same folder, reached by another path.
	link := filepath.Join(elsewhere, "link")
	if err := os.Symlink(folder, link); err != nil {
		t.Skipf("cannot create symbolic links here: %v", err)
	}
	if got := app.fileEntryFor(filepath.Join(link, "GEN.usfm")); got != inFolder {
		t.Errorf("file in the folder by another path: got %+v", got)
	}
}

func TestReviewerNameIsRemembered(t *testing.T) {
	dir := t.TempDir()
	app := NewApp()
	app.initSession(dir)
	if err := app.SaveSettings(session.ApplicationSettings{Theme: "system", ReviewerName: "Ruth"}); err != nil {
		t.Fatal(err)
	}
	restarted := NewApp()
	restarted.initSession(dir)
	if got := restarted.LoadSettings(); got == nil || got.ReviewerName != "Ruth" {
		t.Errorf("settings after restart = %+v, want the name Ruth", got)
	}
}
