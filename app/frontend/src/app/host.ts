import type { ApplicationSettings } from "../components/settings-pane/index.js";
import type { UsfmShellHost } from "../components/usfm-shell/index.js";
import {
  GetHostInfo,
  ListFolderPalettes,
  ListRecentFolders,
  ListUsfmFiles,
  LoadSettings,
  OpenFolder,
  PickFile,
  PickFolder,
  PickPalette,
  ReadFile,
  ReadFilePickerHeader,
  ReadPalette,
  SavePaletteAs,
  SaveSettings,
  WriteFile,
} from "../../wailsjs/go/main/App.js";

type HostInfo = {
  label: string;
  folderPath: string;
};

let cachedHostInfo: HostInfo = { label: "No folder open", folderPath: "" };

async function refreshHostInfo(): Promise<HostInfo> {
  cachedHostInfo = await GetHostInfo();
  return cachedHostInfo;
}

/** Wails-backed {@link UsfmShellHost} with Go-enforced file access rules. */
export function createWailsUsfmShellHost(): UsfmShellHost {
  void refreshHostInfo();

  return {
    get label() {
      return cachedHostInfo.label;
    },
    get folderPath() {
      return cachedHostInfo.folderPath;
    },
    async listRecentFolders() {
      return ListRecentFolders();
    },
    async openFolder(path: string) {
      await OpenFolder(path);
      await refreshHostInfo();
    },
    async pickFolder() {
      await PickFolder();
      await refreshHostInfo();
    },
    async pickFile() {
      return PickFile();
    },
    async listFiles() {
      const info = await refreshHostInfo();
      if (!info.folderPath) {
        return [];
      }
      return ListUsfmFiles(info.folderPath);
    },
    async readFile(fileId: string) {
      return ReadFile(fileId);
    },
    async readFilePickerHeader(fileId: string) {
      try {
        return await ReadFilePickerHeader(fileId);
      } catch {
        return null;
      }
    },
    async writeFile(fileId: string, content: string) {
      await WriteFile(fileId, content);
    },
    async listFolderPalettes() {
      return ListFolderPalettes();
    },
    async readPalette(path: string) {
      return ReadPalette(path);
    },
    async pickPalette() {
      return PickPalette();
    },
    async savePalette(path: string, content: string) {
      await WriteFile(path, content);
    },
    async savePaletteAs({ currentPath, folderPath, content }) {
      return SavePaletteAs(currentPath, folderPath, content);
    },
    async loadSettings() {
      const settings = await LoadSettings();
      if (!settings?.theme) {
        return null;
      }
      return settings as ApplicationSettings;
    },
    async saveSettings(settings: ApplicationSettings) {
      await SaveSettings(settings);
    },
  };
}
