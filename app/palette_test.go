package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadFolderPalette(t *testing.T) {
	app := NewApp()
	if got := app.LoadFolderPalette(); got != (FolderPalette{}) {
		t.Errorf("no folder open: got %+v", got)
	}

	folder := t.TempDir()
	app.data.CurrentFolder = folder
	if got := app.LoadFolderPalette(); got != (FolderPalette{FolderPath: folder}) {
		t.Errorf("no palette in the folder: got %+v", got)
	}

	path := filepath.Join(folder, "characterpalette.txt")
	if err := os.WriteFile(path, []byte("é ñ\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	got := app.LoadFolderPalette()
	if got.File == nil || *got.File != (PaletteFile{Path: path, Name: "characterpalette.txt", Content: "é ñ\n"}) {
		t.Fatalf("got %+v", got)
	}
	if err := app.SavePalette(path, "ʼ"); err != nil {
		t.Error(err)
	}
	if entries, err := app.ListUsfmFiles(folder); err != nil || len(entries) != 0 {
		t.Errorf("the palette is in the file list: %v %v", entries, err)
	}

	if err := os.WriteFile(path, []byte{0xe9}, 0o644); err != nil {
		t.Fatal(err)
	}
	if got := app.LoadFolderPalette(); got.File != nil || got.Error == "" || got.FolderPath != folder {
		t.Errorf("file that is not UTF-8: got %+v", got)
	}
}
