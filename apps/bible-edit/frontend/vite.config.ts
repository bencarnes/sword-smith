import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import { defineConfig } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.join(rootDir, "../../..");

export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      allow: [rootDir, workspaceRoot, path.join(workspaceRoot, "packages")],
    },
  },
  resolve: {
    alias: {
      "@usfm-tools/controls/styles.css": path.join(
        workspaceRoot,
        "packages/usfm-controls/src/styles.css",
      ),
      "@usfm-tools/controls": path.join(workspaceRoot, "packages/usfm-controls/src/index.ts"),
      "@usfm-tools/model": path.join(workspaceRoot, "packages/usfm-model/src/index.ts"),
    },
  },
  css: {
    postcss: {
      plugins: [tailwindcss(), autoprefixer()],
    },
  },
});
