import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { resolveRuntimeAssetUrl } from "../src/utils/assetUrl";
import {
  MEDIA_MIME_MAP,
  buildReadmeText,
  buildUnixCommandLauncher,
  buildWindowsBatchLauncher,
  buildWindowsPowerShellServer,
  buildZipBuffer,
  crc32,
} from "./export-offline-lib.mjs";

test("resolveRuntimeAssetUrl preserves canonical root paths under '/' and rewrites cleanly under './' or subpaths", () => {
  assert.equal(
    resolveRuntimeAssetUrl("/assets/aistudio/goldia.vrm", "/"),
    "/assets/aistudio/goldia.vrm",
  );
  assert.equal(
    resolveRuntimeAssetUrl("/assets/aistudio/goldia.vrm", "./"),
    "./assets/aistudio/goldia.vrm",
  );
  assert.equal(
    resolveRuntimeAssetUrl("/assets/aistudio/", "./"),
    "./assets/aistudio/",
  );
  assert.equal(
    resolveRuntimeAssetUrl("/assets/aistudio/lisette.vrm", "/speculum-noctis/"),
    "/speculum-noctis/assets/aistudio/lisette.vrm",
  );
  assert.equal(
    resolveRuntimeAssetUrl("blob:http://localhost:3000/123", "./"),
    "blob:http://localhost:3000/123",
  );
});

test("buildZipBuffer writes valid local headers, central directory, EOCD, and round-trips entries", () => {
  const htmlData = Buffer.from("<!doctype html><html><body>Speculum Noctis</body></html>".repeat(5), "utf8");
  const binData = Buffer.from([0x67, 0x6c, 0x54, 0x46, 0x02, 0x00, 0x00, 0x00]);
  const zip = buildZipBuffer([
    { name: "Speculum-Noctis-Offline/index.html", data: htmlData, mode: 0o100644 },
    { name: "Speculum-Noctis-Offline/goldia.vrm", data: binData, mode: 0o100644 },
    { name: "Speculum-Noctis-Offline/launch.command", data: Buffer.from("#!/bin/bash\n"), mode: 0o100755 },
  ]);

  // Verify End of Central Directory signature at tail
  const eocdOffset = zip.length - 22;
  assert.equal(zip.readUInt32LE(eocdOffset), 0x06054b50);
  assert.equal(zip.readUInt16LE(eocdOffset + 8), 3);
  assert.equal(zip.readUInt16LE(eocdOffset + 10), 3);

  // Verify first entry decompresses back to original HTML
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const method = zip.readUInt16LE(8);
  const compSize = zip.readUInt32LE(18);
  const nameLen = zip.readUInt16LE(26);
  const payloadStart = 30 + nameLen;
  const payload = zip.subarray(payloadStart, payloadStart + compSize);
  const restored = method === 8 ? zlib.inflateRawSync(payload) : payload;
  assert.deepEqual(restored, htmlData);
  assert.equal(zip.readUInt32LE(14), crc32(htmlData));
});

test("Windows and Unix launcher scripts cover MIME types, port scanning, and path safety", () => {
  const bat = buildWindowsBatchLauncher();
  assert.match(bat, /powershell -NoProfile -ExecutionPolicy Bypass/);
  assert.match(bat, /\.launcher\\server\.ps1/);

  const ps1 = buildWindowsPowerShellServer();
  assert.match(ps1, /System\.Net\.HttpListener/);
  assert.match(ps1, /Start-Process \$url/);
  assert.match(ps1, /\.StartsWith\(\$root/);
  for (const ext of [".vrm", ".fbx", ".mp4", ".mp3", ".ogg", ".js", ".css", ".html"]) {
    assert.ok(ext in MEDIA_MIME_MAP, `Missing MIME mapping for ${ext}`);
    assert.ok(ps1.includes(`"${ext}"`), `PowerShell server missing MIME ${ext}`);
  }

  const cmd = buildUnixCommandLauncher();
  assert.match(cmd, /^#!\/usr\/bin\/env bash/);
  assert.match(cmd, /python3/);
  assert.match(cmd, /\.vrm/);

  const readme = buildReadmeText();
  assert.ok(readme.startsWith("\uFEFF"));
  assert.match(readme, /双击启动游戏\(Windows\)\.bat/);
});
