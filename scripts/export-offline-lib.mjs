/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure helpers for building the self-contained offline Speculum Noctis package:
 * - Zero-dependency Windows PowerShell HTTP server (.bat + .launcher/server.ps1)
 * - Zero-dependency macOS/Linux .command launcher
 * - Pure Node.js ZIP archive builder (UTF-8 filenames + POSIX permissions)
 */

import zlib from "node:zlib";

export const OFFLINE_BUNDLE_DIR_NAME = "Speculum-Noctis-Offline";

export const MEDIA_MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".vrm": "model/gltf-binary",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".fbx": "application/octet-stream",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

const STORE_ONLY_EXTENSIONS = new Set([
  ".vrm",
  ".glb",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".mp3",
  ".ogg",
  ".mp4",
  ".webm",
  ".zip",
]);

export function buildWindowsBatchLauncher() {
  return [
    "@echo off",
    "setlocal",
    'cd /d "%~dp0"',
    'if not exist ".launcher\\server.ps1" (',
    "  echo Missing .launcher\\server.ps1. Please extract the full zip archive first.",
    "  pause",
    "  exit /b 1",
    ")",
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0.launcher\\server.ps1"',
    "if errorlevel 1 (",
    "  echo.",
    "  echo Failed to start local game server.",
    "  pause",
    ")",
    "",
  ].join("\r\n");
}

export function buildWindowsPowerShellServer() {
  const mimeLines = Object.entries(MEDIA_MIME_MAP)
    .map(([ext, mime]) => `  "${ext}" = "${mime}"`)
    .join("\r\n");

  return [
    "$ErrorActionPreference = 'Stop'",
    "$root = [System.IO.Path]::GetFullPath((Resolve-Path (Join-Path $PSScriptRoot '..')).Path)",
    "if (-not $root.EndsWith([System.IO.Path]::DirectorySeparatorChar)) {",
    "  $root = $root + [System.IO.Path]::DirectorySeparatorChar",
    "}",
    "",
    "$mimeTypes = @{",
    mimeLines,
    "}",
    "",
    "$listener = $null",
    "$selectedPort = 0",
    "for ($port = 3456; $port -le 3499; $port++) {",
    "  $candidate = New-Object System.Net.HttpListener",
    '  $candidate.Prefixes.Add("http://127.0.0.1:$port/")',
    "  try {",
    "    $candidate.Start()",
    "    $listener = $candidate",
    "    $selectedPort = $port",
    "    break",
    "  } catch {",
    "    $candidate.Close()",
    "  }",
    "}",
    "",
    "if ($null -eq $listener) {",
    "  Write-Host 'Could not bind any port in 3456..3499.' -ForegroundColor Red",
    "  exit 1",
    "}",
    "",
    '$url = "http://127.0.0.1:$selectedPort/"',
    'Write-Host "Speculum Noctis server running at $url"',
    "Write-Host 'Keep this window open while playing. Close it when finished.'",
    "Start-Process $url",
    "",
    "try {",
    "  while ($listener.IsListening) {",
    "    $ctx = $listener.GetContext()",
    "    $req = $ctx.Request",
    "    $res = $ctx.Response",
    "    try {",
    "      $rawPath = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)",
    "      if ([string]::IsNullOrEmpty($rawPath) -or $rawPath -eq '/') {",
    "        $rawPath = '/index.html'",
    "      }",
    "      $relPath = $rawPath.TrimStart('/').Replace('/', [System.IO.Path]::DirectorySeparatorChar)",
    "      $fullPath = [System.IO.Path]::GetFullPath((Join-Path $root $relPath))",
    "      if (-not $fullPath.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {",
    "        $res.StatusCode = 404",
    "        $res.Close()",
    "        continue",
    "      }",
    "",
    "      $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()",
    "      $contentType = $mimeTypes[$ext]",
    "      if (-not $contentType) { $contentType = 'application/octet-stream' }",
    "      $res.ContentType = $contentType",
    "      $res.Headers.Add('Cache-Control', 'no-cache')",
    "      $res.Headers.Add('Accept-Ranges', 'bytes')",
    "",
    "      $fileInfo = Get-Item -LiteralPath $fullPath",
    "      $totalLen = $fileInfo.Length",
    "      $rangeHeader = $req.Headers['Range']",
    "      $fs = [System.IO.File]::Open($fullPath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)",
    "      try {",
    "        if ($rangeHeader -and $rangeHeader -match '^bytes=(\\d*)-(\\d*)$') {",
    "          $start = if ($Matches[1]) { [int64]$Matches[1] } else { 0 }",
    "          $end = if ($Matches[2]) { [int64]$Matches[2] } else { $totalLen - 1 }",
    "          if ($start -lt 0) { $start = 0 }",
    "          if ($end -ge $totalLen) { $end = $totalLen - 1 }",
    "          if ($start -gt $end) {",
    "            $res.StatusCode = 416",
    "            $res.Close()",
    "            continue",
    "          }",
    "          $chunkLen = $end - $start + 1",
    "          $res.StatusCode = 206",
    "          $res.Headers.Add('Content-Range', \"bytes $start-$end/$totalLen\")",
    "          $res.ContentLength64 = $chunkLen",
    "          $null = $fs.Seek($start, [System.IO.SeekOrigin]::Begin)",
    "          $buf = New-Object byte[] 65536",
    "          $remaining = $chunkLen",
    "          while ($remaining -gt 0) {",
    "            $toRead = [Math]::Min($buf.Length, $remaining)",
    "            $read = $fs.Read($buf, 0, $toRead)",
    "            if ($read -le 0) { break }",
    "            $res.OutputStream.Write($buf, 0, $read)",
    "            $remaining -= $read",
    "          }",
    "        } else {",
    "          $res.StatusCode = 200",
    "          $res.ContentLength64 = $totalLen",
    "          $fs.CopyTo($res.OutputStream)",
    "        }",
    "      } finally {",
    "        $fs.Dispose()",
    "      }",
    "      $res.OutputStream.Close()",
    "    } catch {",
    "      try { $res.Abort() } catch {}",
    "    }",
    "  }",
    "} finally {",
    "  $listener.Stop()",
    "  $listener.Close()",
    "}",
    "",
  ].join("\r\n");
}

export function buildUnixCommandLauncher() {
  return [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    'cd "$(dirname "$0")"',
    "",
    "if command -v python3 >/dev/null 2>&1; then",
    "  PORT=$(python3 - <<'PY'",
    "import socket",
    "for p in range(3456, 3500):",
    "    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:",
    "        if s.connect_ex(('127.0.0.1', p)) != 0:",
    "            print(p)",
    "            break",
    "PY",
    ")",
    '  URL="http://127.0.0.1:${PORT}/"',
    '  echo "Speculum Noctis server running at ${URL}"',
    '  echo "Keep this terminal open while playing. Press Ctrl+C to stop."',
    "  python3 - \"$PORT\" <<'PY' &",
    "import http.server, socketserver, sys",
    "port = int(sys.argv[1])",
    "class Handler(http.server.SimpleHTTPRequestHandler):",
    "    extensions_map = {",
    "        **http.server.SimpleHTTPRequestHandler.extensions_map,",
    "        '.js': 'application/javascript; charset=utf-8',",
    "        '.mjs': 'application/javascript; charset=utf-8',",
    "        '.css': 'text/css; charset=utf-8',",
    "        '.vrm': 'model/gltf-binary',",
    "        '.glb': 'model/gltf-binary',",
    "        '.fbx': 'application/octet-stream',",
    "        '.mp3': 'audio/mpeg',",
    "        '.ogg': 'audio/ogg',",
    "        '.mp4': 'video/mp4',",
    "        '.wasm': 'application/wasm',",
    "    }",
    "class ReusableServer(socketserver.ThreadingTCPServer):",
    "    allow_reuse_address = True",
    "with ReusableServer(('127.0.0.1', port), Handler) as httpd:",
    "    httpd.serve_forever()",
    "PY",
    "  SERVER_PID=$!",
    "  trap 'kill \"$SERVER_PID\" >/dev/null 2>&1 || true' EXIT",
    "  sleep 0.6",
    "  if command -v open >/dev/null 2>&1; then",
    '    open "$URL"',
    "  elif command -v xdg-open >/dev/null 2>&1; then",
    '    xdg-open "$URL"',
    "  fi",
    '  wait "$SERVER_PID"',
    "else",
    '  echo "python3 is required on macOS/Linux to start the local server."',
    "  exit 1",
    "fi",
    "",
  ].join("\n");
}

export function buildReadmeText() {
  const lines = [
    "《Speculum Noctis — 3D 梦境镜之迷宫》离线启动说明",
    "==================================================",
    "",
    "1. 请先【完整解压】整个压缩包到任意文件夹（不要在压缩软件预览窗口内直接运行）。",
    "2. 启动游戏：",
    "   - Windows 电脑：双击【双击启动游戏(Windows).bat】",
    "     （如果弹出“Windows 已保护你的电脑”，点击“更多信息” -> “仍要运行”即可；无需安装任何额外软件）",
    "   - Mac 电脑：双击【启动游戏(Mac与Linux).command】",
    "     （首次运行如提示安全限制，请右键该文件 -> 选择“打开”）",
    "3. 重要提示：",
    "   - 请勿直接双击 index.html 打开，否则浏览器会拦截 3D 模型和音效加载。",
    "   - 游玩期间请保持弹出的黑色终端窗口处于打开状态，关闭窗口即退出本地服务器。",
    "4. 如果想直接生成线上链接发给朋友：",
    "   - 也可以把本文件夹里的全部内容直接拖入 Cloudflare Pages / Netlify Drop 免费生成网址。",
    "",
  ];
  return "\uFEFF" + lines.join("\r\n");
}

// Precompute CRC-32 lookup table for standard PKZIP archives
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Builds a standard ZIP archive buffer in pure Node.js (supports UTF-8 filenames,
 * selective deflate compression, and POSIX file mode attributes).
 * @param {Array<{ name: string, data: Uint8Array, mode?: number }>} entries
 * @returns {Buffer}
 */
export function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const normalizedName = entry.name.replace(/\\/g, "/");
    const nameBuf = Buffer.from(normalizedName, "utf8");
    const rawBuf = Buffer.isBuffer(entry.data)
      ? entry.data
      : Buffer.from(entry.data);
    const dotIdx = normalizedName.lastIndexOf(".");
    const ext = dotIdx >= 0 ? normalizedName.slice(dotIdx).toLowerCase() : "";

    let method = 0;
    let payload = rawBuf;
    if (!STORE_ONLY_EXTENSIONS.has(ext) && rawBuf.length > 64) {
      const deflated = zlib.deflateRawSync(rawBuf, { level: 6 });
      if (deflated.length < rawBuf.length) {
        method = 8;
        payload = deflated;
      }
    }

    const checksum = crc32(rawBuf);

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed: 2.0
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE((3 << 8) | 20, 4); // Unix creator + 2.0
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    const posixMode = entry.mode ?? 0o100644;
    centralHeader.writeUInt32LE(((posixMode & 0xffff) << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}
