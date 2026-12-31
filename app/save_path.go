package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// pickSavePath asks for a path with pick, and adds ext if the user left it out. The
// system's dialog only asks before overwriting the name as it was typed, so if the name
// with ext already exists, this asks with confirm. If the user refuses, it asks for a
// path again. It returns "" if the user cancels.
func pickSavePath(
	suggested, ext string,
	pick func(suggested string) (string, error),
	confirm func(path string) (bool, error),
) (string, error) {
	for {
		path, err := pick(suggested)
		if err != nil || path == "" {
			return "", err
		}
		if strings.EqualFold(filepath.Ext(path), ext) {
			return path, nil
		}
		path += ext
		if _, err := os.Lstat(path); errors.Is(err, os.ErrNotExist) {
			return path, nil
		}
		if ok, err := confirm(path); err != nil {
			return "", err
		} else if ok {
			return path, nil
		}
		suggested = path
	}
}

// askSavePath asks for a path with the system's dialog, as pickSavePath does.
func (a *App) askSavePath(title, suggested, ext string, filters []runtime.FileFilter) (string, error) {
	return pickSavePath(suggested, ext,
		func(suggested string) (string, error) {
			dir := filepath.Dir(suggested)
			// The dialog fails on some systems when it is told to start in a missing folder.
			if info, err := os.Stat(dir); err != nil || !info.IsDir() {
				dir = ""
			}
			return runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{
				Title:            title,
				DefaultDirectory: dir,
				DefaultFilename:  filepath.Base(suggested),
				Filters:          filters,
			})
		},
		a.confirmOverwrite,
	)
}

// confirmOverwrite asks whether to replace an existing file.
func (a *App) confirmOverwrite(path string) (bool, error) {
	// Linux and Windows always label the buttons of a question "Yes" and "No".
	answer, err := runtime.MessageDialog(a.ctx, runtime.MessageDialogOptions{
		Type:          runtime.QuestionDialog,
		Title:         "Replace file?",
		Message:       fmt.Sprintf("%s already exists. Do you want to replace it?", filepath.Base(path)),
		Buttons:       []string{"Yes", "No"},
		DefaultButton: "No",
		CancelButton:  "No",
	})
	return answer == "Yes", err
}
