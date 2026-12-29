package main

import (
	"context"
	"embed"
	"log"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
)

//go:embed all:frontend/dist
var assets embed.FS

// The window icon on Linux. It is smaller than build/appicon.png because GTK
// ignores large window icons. On Windows and macOS, `wails build` puts the icon
// in the app itself.
//
//go:embed windowicon.png
var windowIcon []byte

func main() {
	app := NewApp()
	usfmService := NewUsfmService()

	err := wails.Run(&options.App{
		Title:  "SwordSmith",
		Width:  1280,
		Height: 800,
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		OnStartup: func(ctx context.Context) {
			app.startup(ctx)
			usfmService.startup(ctx)
		},
		OnShutdown: func(ctx context.Context) {
			usfmService.shutdown()
		},
		OnBeforeClose: app.BeforeClose,
		Linux: &linux.Options{
			Icon: windowIcon,
			// Wayland desktops ignore Icon. They use this name to find the launcher
			// entry, SwordSmith.desktop (see build.ts), and take the icon from there.
			ProgramName: "SwordSmith",
		},
		Bind: []interface{}{
			app,
			usfmService,
		},
	})
	if err != nil {
		log.Fatal(err)
	}
}
