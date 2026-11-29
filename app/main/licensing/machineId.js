'use strict';
/**
 * Mã máy 16 byte (Base64URL) = SHA-256("hak-device-v1\n" + MachineGuid + "\n" + số seri phần cứng)[0..16) — cùng công thức với bản Báo cáo ngày.
 * Windows: MachineGuid (HKLM\SOFTWARE\Microsoft\Cryptography, khung nhìn 64 bit) + số seri bo mạch → UUID hệ thống → ổ đĩa 0.
 * Linux/macOS chỉ để chạy thử / CI (app phát hành chỉ cho Windows): /etc/machine-id hoặc IOPlatformUUID.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const PLACEHOLDER = /^(?:0+|F+|[0-]+|[F-]+|DEFAULT STRING|TO BE FILLED BY O\.?E\.?M\.?|UNKNOWN|NONE|NOT SPECIFIED|SYSTEM SERIAL NUMBER)$/;

/** Chuẩn hóa như bản tham chiếu: bỏ khoảng trắng, IN HOA, loại giá trị giữ chỗ của nhà sản xuất. */
function normalize(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim().toUpperCase();
  return PLACEHOLDER.test(v) ? null : v;
}

function fingerprint(machine, serial) {
  const m = normalize(machine);
  if (!m) throw new Error('Không đọc được định danh của máy.');
  const hash = crypto.createHash('sha256').update(`hak-device-v1\n${m}\n${normalize(serial) || ''}`, 'utf8').digest();
  return hash.subarray(0, 16).toString('base64url');
}

const system32 = (exe) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', exe);

function readWindows() {
  const reg = execFileSync(system32('reg.exe'), ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  const guid = (/MachineGuid\s+REG_SZ\s+(\S+)/i.exec(reg) || [])[1];
  const script = "$ErrorActionPreference='SilentlyContinue';"
    + "$b=(Get-CimInstance Win32_BaseBoard).SerialNumber;$u=(Get-CimInstance Win32_ComputerSystemProduct).UUID;$d=(Get-CimInstance Win32_DiskDrive|Where-Object {$_.Index -eq 0}).SerialNumber;"
    + "[Console]::OutputEncoding=[Text.Encoding]::UTF8;@($b,$u,$d)|ForEach-Object {[string]$_}";
  let serials = [];
  try {
    const out = execFileSync(system32('WindowsPowerShell\\v1.0\\powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { encoding: 'utf8', timeout: 20000, windowsHide: true });
    serials = out.split(/\r?\n/);
  } catch { /* không đọc được seri: dùng MachineGuid */ }
  return { machine: guid, serial: serials.map(normalize).find(Boolean) || '' };
}

function readOther() {
  if (process.platform === 'darwin') {
    const out = execFileSync('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], { encoding: 'utf8', timeout: 5000 });
    return { machine: (/"IOPlatformUUID"\s*=\s*"([^"]+)"/.exec(out) || [])[1], serial: '' };
  }
  for (const f of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
    try { const v = fs.readFileSync(f, 'utf8').trim(); if (v) return { machine: v, serial: '' }; } catch { /* thử file kế */ }
  }
  return { machine: null, serial: '' };
}

let cached = null;
/** Mã máy của máy hiện tại (đọc một lần mỗi tiến trình). */
function currentMachine() {
  if (!cached) { const r = process.platform === 'win32' ? readWindows() : readOther(); cached = fingerprint(r.machine, r.serial); }
  return cached;
}

module.exports = { normalize, fingerprint, currentMachine };
