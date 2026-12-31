package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/usfm-tools/sword-smith/internal/files"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// PaletteFile is a character palette read from a file.
type PaletteFile struct {
	Path    string `json:"path"`
	Name    string `json:"name"`
	Content string `json:"content"`
}

// FolderPalettes lists the character palettes in the current folder. Error gives the
// reason if the folder could not be read.
type FolderPalettes struct {
	FolderPath string      `json:"folderPath"`
	Files      []FileEntry `json:"files"`
	Error      string      `json:"error"`
}

// newPaletteName is the name suggested for a palette without a file.
const newPaletteName = "characters" + files.PaletteExtension

var paletteFilters = []runtime.FileFilter{{
	DisplayName: "Character palettes (*.charpal)",
	// Patterns are case-sensitive on Linux.
	Pattern: "*.charpal;*.CHARPAL",
}}

// ListFolderPalettes lists the *.charpal files in the current folder.
func (a *App) ListFolderPalettes() FolderPalettes {
	result := FolderPalettes{FolderPath: a.data.CurrentFolder, Files: []FileEntry{}}
	entries, err := listFiles(result.FolderPath, files.IsPalettePath)
	switch {
	case err == nil:
		result.Files = entries
	case !errors.Is(err, os.ErrNotExist): // a folder that is gone has no palettes
		result.Error = err.Error()
	}
	return result
}

// ReadPalette reads a palette file from any folder.
func (a *App) ReadPalette(path string) (*PaletteFile, error) {
	if !files.IsPalettePath(path) {
		return nil, fmt.Errorf("%s is not a character palette (*%s)", filepath.Base(path), files.PaletteExtension)
	}
	content, err := a.files.Read(path)
	if err != nil {
		return nil, err
	}
	return &PaletteFile{Path: path, Name: filepath.Base(path), Content: string(content)}, nil
}

// PickPalette prompts the user to choose a palette file and reads it. It returns nil
// if the user cancels.
func (a *App) PickPalette() (*PaletteFile, error) {
	path, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title:   "Load character palette",
		Filters: paletteFilters,
	})
	if err != nil || path == "" {
		return nil, err
	}
	return a.ReadPalette(path)
}

// SavePaletteAs prompts the user for a file and writes the palette to it. The dialog
// suggests currentPath or, for a palette without a file, characters.charpal in
// folderPath. It returns nil if the user cancels.
func (a *App) SavePaletteAs(currentPath string, folderPath string, content string) (*PaletteFile, error) {
	suggested := filepath.Join(folderPath, newPaletteName)
	if currentPath != "" {
		suggested = currentPath
	}
	path, err := pickSavePath(suggested, files.PaletteExtension,
		func(suggested string) (string, error) {
			dir := filepath.Dir(suggested)
			// The dialog fails on some systems when it is told to start in a missing folder.
			if info, err := os.Stat(dir); err != nil || !info.IsDir() {
				dir = ""
			}
			return runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
				Title:            "Save character palette",
				DefaultDirectory: dir,
				DefaultFilename:  filepath.Base(suggested),
				Filters:          paletteFilters,
			})
		},
		a.confirmOverwrite,
	)
	if err != nil || path == "" {
		return nil, err
	}
	if err := a.files.Write(path, []byte(content)); err != nil {
		return nil, err
	}
	return &PaletteFile{Path: path, Name: filepath.Base(path), Content: content}, nil
}
