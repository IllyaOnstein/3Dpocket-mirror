/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Packages `dist/` into `export/Speculum-Noctis-Offline/` and
 * `export/Speculum-Noctis-Offline.zip` with zero-dependency local HTTP launchers.
 */

import fs from "node:fs";
import path from "node:path";
import {
  OFFLINE_BUNDLE_DIR_NAME,
  buildReadmeText,
  buildUnixCommandLauncher,
  buildWindowsBatchLauncher,
  buildWindowsPowerShellServer,
  buildZipBuffer,
} from "./export-offline-lib.mjs";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const exportRoot = path.join(rootDir, "export");
const bundleDir = path.join(exportRoot, OFFLINE_BUNDLE_DIR_NAME);
const zipPath = path.join(exportRoot, `${OFFLINE_BUNDLE_DIR_NAME}.zip`);

if (!fs.existsSync(path.join(distDir, "index.html"))) {
  console.error("Missing dist/index.html. Run `npm run build` first.");
  process.exit(1);
}

fs.rmSync(bundleDir, { recursive: true, force: true });
fs.mkdirSync(bundleDir, { recursive: true });
fs.cpSync(distDir, bundleDir, { recursive: true });

const launcherDir = path.join(bundleDir, ".launcher");
fs.mkdirSync(launcherDir, { recursive: true });

fs.writeFileSync(
  path.join(bundleDir, "双击启动游戏(Windows).bat"),
  buildWindowsBatchLauncher(),
  "utf8",
);
fs.writeFileSync(
  path.join(launcherDir, "server.ps1"),
  buildWindowsPowerShellServer(),
  "utf8",
);

const unixLauncherPath = path.join(bundleDir, "启动游戏(Mac与Linux).command");
fs.writeFileSync(unixLauncherPath, buildUnixCommandLauncher(), "utf8");
fs.chmodSync(unixLauncherPath, 0o755);

fs.writeFileSync(
  path.join(bundleDir, "使用说明.txt"),
  buildReadmeText(),
  "utf8",
);

function collectZipEntries(dir, prefix = "") {
  const results = [];
  const items = fs.readdirSync(dir, { withFileTypes: true });
  for (const item of items) {
    const abs = path.join(dir, item.name);
    const rel = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) {
      results.push(...collectZipEntries(abs, rel));
    } else if (item.isFile()) {
      const stat = fs.statSync(abs);
      results.push({
        name: rel,
        data: fs.readFileSync(abs),
        mode: 0o100000 | (stat.mode & 0o777),
      });
    }
  }
  return results;
}

const entries = collectZipEntries(bundleDir, OFFLINE_BUNDLE_DIR_NAME);
const zipBuffer = buildZipBuffer(entries);
fs.writeFileSync(zipPath, zipBuffer);

const sizeMb = (zipBuffer.length / (1024 * 1024)).toFixed(2);
console.log(`Offline bundle created: ${bundleDir}`);
console.log(`ZIP archive created: ${zipPath} (${sizeMb} MB, ${entries.length} files)`);
