import type { ApplicationSettings } from "../components/settings-pane/index.js";
import type { UsfmShellHost } from "../components/usfm-shell/index.js";
import {
  ExportReviewSchema,
  GetHostInfo,
  ListFolderCompanions,
  ListRecentFolders,
  ListUsfmFiles,
  LoadSettings,
  OpenFolder,
  PickFile,
  PickFolder,
  PickCompanion,
  ReadFile,
  ReadFilePickerHeader,
  ReadCompanion,
  SaveCompanionAs,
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
    async listFolderCompanions(kind) {
      return ListFolderCompanions(kind);
    },
    async readCompanion(kind, path) {
      return ReadCompanion(kind, path);
    },
    async pickCompanion(kind) {
      return PickCompanion(kind);
    },
    async saveCompanion(path: string, content: string) {
      await WriteFile(path, content);
    },
    async saveCompanionAs({ kind, currentPath, folderPath, content }) {
      return SaveCompanionAs(kind, currentPath, folderPath, content);
    },
    async exportReviewSchema(content) {
      await ExportReviewSchema(content);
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
