package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/usfm-tools/sword-smith/internal/files"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// companionKind describes a kind of companion file: a file that is not USFM itself, but
// is kept in the same folder as the USFM files and found by its extension.
type companionKind struct {
	label   string // as in "Load character palette"
	ext     string
	newName string // suggested for one without a file, without the extension
}

// companionKinds has the kinds by the name that the frontend uses.
var companionKinds = map[string]companionKind{
	"palette": {label: "character palette", ext: files.PaletteExtension, newName: "characters"},
	"review":  {label: "review", ext: files.ReviewExtension, newName: "review"},
}

func companionKindFor(name string) (companionKind, error) {
	kind, ok := companionKinds[name]
	if !ok {
		return kind, fmt.Errorf("unknown kind of file: %s", name)
	}
	return kind, nil
}

func (k companionKind) matches(path string) bool {
	return strings.EqualFold(filepath.Ext(path), k.ext)
}

func (k companionKind) filters() []runtime.FileFilter {
	return []runtime.FileFilter{{
		DisplayName: fmt.Sprintf("%s%s files (*%s)", strings.ToUpper(k.label[:1]), k.label[1:], k.ext),
		// Patterns are case-sensitive on Linux.
		Pattern: fmt.Sprintf("*%s;*%s", k.ext, strings.ToUpper(k.ext)),
	}}
}

// CompanionFile is the content of a companion file.
type CompanionFile struct {
	Path    string `json:"path"`
	Name    string `json:"name"`
	Content string `json:"content"`
}

// FolderCompanions lists the companion files of one kind in the current folder. Error
// gives the reason if the folder could not be read.
type FolderCompanions struct {
	FolderPath string      `json:"folderPath"`
	Files      []FileEntry `json:"files"`
	Error      string      `json:"error"`
}

// ListFolderCompanions lists the companion files of a kind in the current folder.
func (a *App) ListFolderCompanions(kindName string) (FolderCompanions, error) {
	result := FolderCompanions{FolderPath: a.data.CurrentFolder, Files: []FileEntry{}}
	kind, err := companionKindFor(kindName)
	if err != nil {
		return result, err
	}
	entries, err := listFiles(result.FolderPath, kind.matches)
	switch {
	case err == nil:
		result.Files = entries
	case !errors.Is(err, os.ErrNotExist): // a folder that is gone has no files
		result.Error = err.Error()
	}
	return result, nil
}

// ReadCompanion reads a companion file from any folder.
func (a *App) ReadCompanion(kindName string, path string) (*CompanionFile, error) {
	kind, err := companionKindFor(kindName)
	if err != nil {
		return nil, err
	}
	if !kind.matches(path) {
		return nil, fmt.Errorf("%s is not a %s (*%s)", filepath.Base(path), kind.label, kind.ext)
	}
	content, err := a.files.Read(path)
	if err != nil {
		return nil, err
	}
	return &CompanionFile{Path: path, Name: filepath.Base(path), Content: string(content)}, nil
}

// PickCompanion prompts the user to choose a companion file and reads it. It returns
// nil if the user cancels.
func (a *App) PickCompanion(kindName string) (*CompanionFile, error) {
	kind, err := companionKindFor(kindName)
	if err != nil {
		return nil, err
	}
	path, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{
		Title:   "Load " + kind.label,
		Filters: kind.filters(),
	})
	if err != nil || path == "" {
		return nil, err
	}
	return a.ReadCompanion(kindName, path)
}

// SaveCompanionAs prompts the user for a file and writes content to it. The dialog
// suggests currentPath or, when that is empty, a new name in folderPath. It returns nil
// if the user cancels.
func (a *App) SaveCompanionAs(kindName, currentPath, folderPath, content string) (*CompanionFile, error) {
	kind, err := companionKindFor(kindName)
	if err != nil {
		return nil, err
	}
	suggested := filepath.Join(folderPath, kind.newName+kind.ext)
	if currentPath != "" {
		suggested = currentPath
	}
	path, err := a.askSavePath("Save "+kind.label, suggested, kind.ext, kind.filters())
	if err != nil || path == "" {
		return nil, err
	}
	if err := a.files.Write(path, []byte(content)); err != nil {
		return nil, err
	}
	return &CompanionFile{Path: path, Name: filepath.Base(path), Content: content}, nil
}

// reviewSchemaName is the name suggested for the schema of review files.
const reviewSchemaName = "usfmrev.schema.json"

// ExportReviewSchema prompts the user for a .json file and writes the JSON Schema of
// review files to it. It does nothing if the user cancels.
func (a *App) ExportReviewSchema(content string) error {
	path, err := a.askSavePath(
		"Export the schema of review files",
		filepath.Join(a.data.CurrentFolder, reviewSchemaName),
		".json",
		[]runtime.FileFilter{{DisplayName: "JSON files (*.json)", Pattern: "*.json;*.JSON"}},
	)
	if err != nil || path == "" {
		return err
	}
	return writeReviewSchema(path, content)
}

// writeReviewSchema writes to a path that the user chose. The file service does not allow
// it, because the app may not write JSON files in general.
func writeReviewSchema(path, content string) error {
	if files.IsSessionPath(path) {
		return fmt.Errorf("%s holds the settings of the app; choose another name", filepath.Base(path))
	}
	return os.WriteFile(path, []byte(content), 0o644)
}
