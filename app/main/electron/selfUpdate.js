'use strict';
/**
 * Tự cập nhật Windows: sinh lệnh PowerShell chờ app thoát rồi chạy bộ cài im lặng.
 * KHÔNG nội suy đường dẫn vào chuỗi lệnh: kịch bản là HẰNG SỐ (truyền bằng -EncodedCommand), đường dẫn bộ cài + PID đi qua BIẾN MÔI TRƯỜNG
 * và Start-Process nhận mảng đối số cố định — đường dẫn chứa & % ^ ' " hay dấu cách không thể thành lệnh.
 */
const path = require('node:path');

const SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  '$parentPid = [int]$env:DGVC_PARENT_PID',
  '$setup = $env:DGVC_SETUP_FILE',
  '$parent = Get-Process -Id $parentPid -ErrorAction SilentlyContinue',
  'if ($null -ne $parent) {',
  '  try { Wait-Process -InputObject $parent -Timeout 45 -ErrorAction Stop }',
  '  catch { if (-not $parent.HasExited) { throw } }',
  '}',
  "$installer = Start-Process -FilePath $setup -ArgumentList @('/S', '/MODE=update', '/RELAUNCH') -PassThru",
  '$installer.WaitForExit()',
  'exit $installer.ExitCode',
].join('\n');

function powershellPath(systemRoot = process.env.SystemRoot || process.env.windir || 'C:\\Windows') {
  return path.win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

/** Trả { command, args, options } để spawn — không thực thi. */
function buildWindowsUpdateLaunch(setupFile, { parentPid = process.pid, env = process.env } = {}) {
  if (typeof setupFile !== 'string' || !setupFile || /[\0\r\n]/.test(setupFile)) throw new Error('Đường dẫn bộ cài không hợp lệ');
  if (!Number.isInteger(parentPid) || parentPid <= 0 || parentPid > 0x7fffffff) throw new Error('PID cập nhật không hợp lệ');
  return {
    command: powershellPath(env.SystemRoot || env.windir),
    args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')],
    options: { detached: true, stdio: 'ignore', windowsHide: true, env: { ...env, DGVC_PARENT_PID: String(parentPid), DGVC_SETUP_FILE: setupFile } },
  };
}

function launchWindowsUpdate(setupFile, spawn = require('node:child_process').spawn, options) {
  const l = buildWindowsUpdateLaunch(setupFile, options);
  const child = spawn(l.command, l.args, l.options);
  if (typeof child.on === 'function') child.on('error', () => {}); // không có powershell.exe / bị chặn: không để sự kiện 'error' không được bắt làm sập tiến trình chính
  child.unref();
  return child;
}

module.exports = { SCRIPT, powershellPath, buildWindowsUpdateLaunch, launchWindowsUpdate };
