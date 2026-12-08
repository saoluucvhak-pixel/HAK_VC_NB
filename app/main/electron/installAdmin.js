'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { performance } = require('node:perf_hooks');
const { AppError } = require('../../shared/errors');
const { writeAtomic } = require('../repo/Journal');

const nativeExec = promisify(execFile);
const PURPOSES = new Set([
  'company.add', 'company.import', 'company.relink', 'company.change', 'company.remove',
  'data.changeFolder', 'data.restore', 'archive.manage', 'storage.migrate',
  'period.lock', 'license.renew', 'auth.manage',
]);
const SID = /^S-1-\d{1,16}(?:-\d{1,10}){1,15}$/;

async function verifyWindowsSid(purpose, packaged) {
  if (process.platform !== 'win32' || !process.env.SystemRoot) throw new AppError('FORBIDDEN', 'Cần xác thực tài khoản Windows.');
  const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const nativeDir = packaged ? path.join(process.resourcesPath, 'app.asar.unpacked', 'main', 'native') : path.join(__dirname, '../native');
  const command = "$ErrorActionPreference='Stop'; try { Add-Type -Path $env:DGVC_NATIVE_SOURCE; $sid = [InstallAuth]::VerifySid($env:DGVC_NATIVE_PURPOSE); if (-not $sid) { exit 1 }; [Console]::WriteLine($sid); exit 0 } catch { exit 2 }";
  try {
    const { stdout } = await nativeExec(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command],
      { windowsHide: true, timeout: 120000, maxBuffer: 16384, env: { ...process.env, DGVC_NATIVE_SOURCE: path.join(nativeDir, 'InstallAuth.cs'), DGVC_NATIVE_PURPOSE: purpose } });
    return stdout.trim();
  } catch (error) {
    if (error.code === 1) return null;
    throw new AppError('FORBIDDEN', 'Không thực hiện được xác thực Windows.');
  }
}

class InstallAdmin {
  constructor({ file, protector, verifySid, now = () => performance.now() }) {
    this.file = file;
    this.protector = protector;
    this.verifySid = verifySid;
    this.now = now;
    this.verifying = false;
  }

  _read() {
    let encrypted;
    try { encrypted = fs.readFileSync(this.file); }
    catch (error) {
      if (error.code === 'ENOENT') return null;
      throw new AppError('INTEGRITY_ERROR', 'Không đọc được danh tính quản trị bản cài.');
    }
    try {
      const { version, sid } = JSON.parse(this.protector.decryptString(encrypted));
      if (version === 1 && SID.test(sid)) return sid;
    } catch { /* giữ tệp để xử lý phục hồi */ }
    throw new AppError('INTEGRITY_ERROR', 'Danh tính quản trị bản cài không hợp lệ trên tài khoản Windows này.');
  }

  status() { return { enrolled: this._read() !== null }; }

  async _verify(purpose) {
    if (this.verifying) throw new AppError('DATA_LOCKED', 'Đang chờ xác thực Windows.');
    this.verifying = true;
    try {
      const sid = await this.verifySid(purpose);
      if (!SID.test(sid)) throw new AppError('FORBIDDEN', 'Chưa xác thực tài khoản Windows.');
      return sid;
    } finally { this.verifying = false; }
  }

  async enroll(assertContext) {
    assertContext();
    if (this._read() || !this.protector.isEncryptionAvailable()) throw new AppError('FORBIDDEN', 'Không thể đăng ký mới quản trị bản cài.');
    const sid = await this._verify('install.bootstrap');
    assertContext();
    if (this._read()) throw new AppError('FORBIDDEN', 'Quản trị bản cài đã được đăng ký.');
    writeAtomic(this.file, this.protector.encryptString(JSON.stringify({ version: 1, sid })));
  }

  async stepUp(purpose, assertContext) {
    if (!PURPOSES.has(purpose)) throw new AppError('FORBIDDEN', 'Thao tác quản trị bản cài không hợp lệ.');
    assertContext();
    const enrolled = this._read();
    if (!enrolled) throw new AppError('FORBIDDEN', 'Đăng ký quản trị bản cài trong Cài đặt → Đăng nhập trước khi tiếp tục.');
    const sid = await this._verify(purpose);
    assertContext();
    if (sid !== enrolled || sid !== this._read()) throw new AppError('FORBIDDEN', 'Tài khoản Windows không phải quản trị đã đăng ký.');
    const expires = this.now() + 120000;
    let used = false;
    return (operation) => {
      assertContext();
      if (operation !== purpose || used || this.now() >= expires || this._read() !== sid) throw new AppError('FORBIDDEN', 'Xác thực Windows đã hết hiệu lực cho thao tác này.');
      used = true;
    };
  }
}

module.exports = { InstallAdmin, verifyWindowsSid };
