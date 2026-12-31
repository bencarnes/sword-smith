package main

import (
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

// FolderPalette is the character palette of the current folder. File is nil when the
// folder has none, or when it could not be read; Error then gives the reason.
type FolderPalette struct {
	FolderPath string       `json:"folderPath"`
	File       *PaletteFile `json:"file"`
	Error      string       `json:"error"`
}

var paletteFilters = []runtime.FileFilter{
	{DisplayName: "Text files (*.txt)", Pattern: "*.txt;*.TXT"},
	{DisplayName: "All files", Pattern: "*"},
}

// LoadFolderPalette reads characterpalette.txt in the current folder.
func (a *App) LoadFolderPalette() FolderPalette {
	result := FolderPalette{FolderPath: a.data.CurrentFolder}
	if result.FolderPath == "" {
		return result
	}
	path := filepath.Join(result.FolderPath, files.PaletteFileName)
	if _, err := os.Stat(path); os.IsNotExist(err) {
		return result
	}
	file, err := a.openPalette(path)
	if err != nil {
		result.Error = err.Error()
		return result
	}
	result.File = file
	return result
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
	return a.openPalette(path)
}

// openPalette reads a palette from a path that the user chose or that belongs to the
// current folder.
func (a *App) openPalette(path string) (*PaletteFile, error) {
	if err := a.files.AllowPalette(path); err != nil {
		return nil, err
	}
	content, err := a.files.ReadPalette(path)
	if err != nil {
		return nil, err
	}
	return &PaletteFile{Path: path, Name: filepath.Base(path), Content: content}, nil
}

// SavePalette writes a palette back to the file it came from.
func (a *App) SavePalette(path string, content string) error {
	return a.files.WritePalette(path, content)
}

// SavePaletteAs prompts the user for a file and writes the palette to it. The dialog
// suggests currentPath or, for a palette without a file, characterpalette.txt in
// folderPath. It returns nil if the user cancels.
func (a *App) SavePaletteAs(currentPath string, folderPath string, content string) (*PaletteFile, error) {
	dir, name := folderPath, files.PaletteFileName
	if currentPath != "" {
		dir, name = filepath.Dir(currentPath), filepath.Base(currentPath)
	}
	// The dialog fails on some systems when it is told to start in a missing folder.
	if info, err := os.Stat(dir); err != nil || !info.IsDir() {
		dir = ""
	}
	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
		Title:            "Save character palette",
		DefaultDirectory: dir,
		DefaultFilename:  name,
		Filters:          paletteFilters,
	})
	if err != nil || path == "" {
		return nil, err
	}
	if err := a.files.AllowPalette(path); err != nil {
		return nil, err
	}
	if err := a.files.WritePalette(path, content); err != nil {
		return nil, err
	}
	return &PaletteFile{Path: path, Name: filepath.Base(path), Content: content}, nil
}
