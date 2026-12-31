package main

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/usfm-tools/sword-smith/internal/files"
)

func writeFiles(t *testing.T, folder string, names ...string) {
	t.Helper()
	for _, name := range names {
		if err := os.WriteFile(filepath.Join(folder, name), []byte("{}"), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

func listCompanions(t *testing.T, app *App, kind string) FolderCompanions {
	t.Helper()
	got, err := app.ListFolderCompanions(kind)
	if err != nil {
		t.Fatal(err)
	}
	return got
}

func TestListFolderCompanions(t *testing.T) {
	app := NewApp()
	if got := listCompanions(t, app, "palette"); got.FolderPath != "" || len(got.Files) != 0 || got.Error != "" {
		t.Errorf("no folder open: got %+v", got)
	}

	folder := t.TempDir()
	app.data.CurrentFolder = folder
	writeFiles(t, folder, "GEN.usfm", "notes.txt", "a.charpal", "b.CHARPAL", "ruth.usfmrev")
	if err := os.Mkdir(filepath.Join(folder, "folder.charpal"), 0o755); err != nil {
		t.Fatal(err)
	}
	got := listCompanions(t, app, "palette")
	if got.FolderPath != folder || got.Error != "" || len(got.Files) != 2 ||
		got.Files[0] != (FileEntry{ID: filepath.Join(folder, "a.charpal"), Name: "a.charpal"}) ||
		got.Files[1].Name != "b.CHARPAL" {
		t.Errorf("got %+v", got)
	}
	if got := listCompanions(t, app, "review"); len(got.Files) != 1 || got.Files[0].Name != "ruth.usfmrev" {
		t.Errorf("reviews: got %+v", got)
	}
	if _, err := app.ListFolderCompanions("other"); err == nil {
		t.Error("accepted an unknown kind")
	}
	if entries, err := app.ListUsfmFiles(folder); err != nil || len(entries) != 1 {
		t.Errorf("the file list has more than the USFM file: %v %v", entries, err)
	}

	app.data.CurrentFolder = filepath.Join(folder, "gone")
	if got := listCompanions(t, app, "palette"); got.Files == nil || len(got.Files) != 0 || got.Error != "" {
		t.Errorf("missing folder: got %+v", got)
	}
}

func TestReadCompanion(t *testing.T) {
	app := NewApp()
	folder := t.TempDir()
	path := filepath.Join(folder, "mine.usfmrev")
	if err := app.WriteFile(path, `["é"]`); err != nil {
		t.Fatal(err)
	}
	got, err := app.ReadCompanion("review", path)
	if err != nil || *got != (CompanionFile{Path: path, Name: "mine.usfmrev", Content: `["é"]`}) {
		t.Errorf("got %+v, %v", got, err)
	}

	writeFiles(t, folder, "GEN.usfm")
	if _, err := app.ReadCompanion("review", filepath.Join(folder, "GEN.usfm")); err == nil {
		t.Error("read a USFM file as a review")
	}
	if _, err := app.ReadCompanion("palette", path); err == nil {
		t.Error("read a review as a palette")
	}
	if err := os.WriteFile(path, []byte{0xe9}, 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := app.ReadCompanion("review", path); !errors.Is(err, files.ErrNotUTF8) {
		t.Errorf("got %v, want ErrNotUTF8", err)
	}
}

func TestPickSavePath(t *testing.T) {
	folder := t.TempDir()
	writeFiles(t, folder, "taken.charpal")
	in := func(name string) string {
		if name == "" {
			return ""
		}
		return filepath.Join(folder, name)
	}

	for _, test := range []struct {
		name     string
		picks    []string // what the user picks each time the dialog opens
		answers  []bool   // whether to overwrite, each time that is asked
		want     string
		lastSeen string // the name suggested by the last dialog
	}{
		{"with the extension", []string{"new.charpal"}, nil, "new.charpal", "start.charpal"},
		{"the system already asked", []string{"taken.charpal"}, nil, "taken.charpal", "start.charpal"},
		{"upper case", []string{"new.CHARPAL"}, nil, "new.CHARPAL", "start.charpal"},
		{"adds the extension", []string{"new"}, nil, "new.charpal", "start.charpal"},
		{"other extension", []string{"new.txt"}, nil, "new.txt.charpal", "start.charpal"},
		{"overwrite", []string{"taken"}, []bool{true}, "taken.charpal", "start.charpal"},
		{"do not overwrite", []string{"taken", "other"}, []bool{false}, "other.charpal", "taken.charpal"},
		{"do not overwrite, then cancel", []string{"taken", ""}, []bool{false}, "", "taken.charpal"},
		{"cancel", []string{""}, nil, "", "start.charpal"},
	} {
		t.Run(test.name, func(t *testing.T) {
			picks, answers, seen := test.picks, test.answers, ""
			got, err := pickSavePath(in("start.charpal"), ".charpal",
				func(suggested string) (string, error) {
					seen = suggested
					pick := picks[0]
					picks = picks[1:]
					return in(pick), nil
				},
				func(path string) (bool, error) {
					if len(answers) == 0 {
						t.Fatalf("asked about %s", path)
					}
					answer := answers[0]
					answers = answers[1:]
					return answer, nil
				})
			if err != nil || got != in(test.want) || seen != in(test.lastSeen) {
				t.Errorf("got %q, %v after suggesting %q", got, err, seen)
			}
			if len(picks) > 0 || len(answers) > 0 {
				t.Errorf("not asked: %v %v", picks, answers)
			}
		})
	}
}

func TestWriteReviewSchema(t *testing.T) {
	folder := t.TempDir()
	path := filepath.Join(folder, "usfmrev.schema.json")
	if err := writeReviewSchema(path, "{}"); err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(path); string(got) != "{}" {
		t.Errorf("file holds %q", got)
	}
	if err := writeReviewSchema(filepath.Join(folder, files.SessionFileName), "{}"); err == nil {
		t.Error("overwrote the settings")
	}
}
