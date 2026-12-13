'use strict';
/**
 * Tự cập nhật Windows: sinh lệnh PowerShell chờ app thoát rồi chạy bộ cài im lặng.
 * KHÔNG nội suy đường dẫn vào chuỗi lệnh: kịch bản là HẰNG SỐ (truyền bằng -EncodedCommand), đường dẫn bộ cài + PID đi qua BIẾN MÔI TRƯỜNG
 * và Start-Process nhận mảng đối số cố định — đường dẫn chứa & % ^ ' " hay dấu cách không thể thành lệnh.
 */
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);
const FLAGS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand'];
const encoded = (script) => Buffer.from(script, 'utf16le').toString('base64');

const SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$ProgressPreference = 'SilentlyContinue'",
  '$parentPid = [int]$env:DGVC_PARENT_PID',
  '$setup = $env:DGVC_SETUP_FILE',
  '$parent = Get-Process -Id $parentPid -ErrorAction SilentlyContinue',
  'if ($null -ne $parent -and -not $parent.WaitForExit(45000)) {',
  "  [Console]::Error.WriteLine('DGVC updater: parent process is still running after 45 seconds.')",
  '  exit 75',
  '}',
  "$installer = Start-Process -FilePath $setup -ArgumentList @('/S', '/MODE=update', '/RELAUNCH') -PassThru",
  '$installer.WaitForExit()',
  'exit $installer.ExitCode',
].join('\n');

const BOOTSTRAP = [
  "$ErrorActionPreference = 'Stop'",
  "$ProgressPreference = 'SilentlyContinue'",
  "Start-Process -FilePath $env:DGVC_UPDATE_POWERSHELL -WindowStyle Hidden -ArgumentList @('-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $env:DGVC_UPDATE_SCRIPT)",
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
    args: [...FLAGS, encoded(SCRIPT)],
    options: { windowsHide: true, env: { ...env, DGVC_PARENT_PID: String(parentPid), DGVC_SETUP_FILE: setupFile } },
  };
}

async function startWindowsUpdate(setupFile, options, run = execFileAsync) {
  const worker = buildWindowsUpdateLaunch(setupFile, options);
  // Chờ PowerShell mở trình cập nhật trong cửa sổ ẩn riêng trước khi Electron thoát.
  // PowerShell được spawn với DETACHED_PROCESS có thể thoát ngay mà bỏ qua -EncodedCommand.
  await run(worker.command, [...FLAGS, encoded(BOOTSTRAP)], {
    windowsHide: true,
    timeout: 15000,
    env: { ...worker.options.env, DGVC_UPDATE_POWERSHELL: worker.command, DGVC_UPDATE_SCRIPT: worker.args.at(-1) },
  });
}

module.exports = { SCRIPT, powershellPath, buildWindowsUpdateLaunch, startWindowsUpdate };
