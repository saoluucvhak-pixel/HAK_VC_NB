param(
  [Parameter(Mandatory=$true)][string]$Installer,
  [Parameter(Mandatory=$true)][string]$PreviousInstaller,
  [Parameter(Mandatory=$true)][string]$TestRoot,
  [switch]$Isolated,
  [switch]$ProductionCheck,
  [string]$PreviousVersion = '1.12.0'   # phiên bản của -PreviousInstaller khi kiểm bản production (1.12.0, 1.13.0, 1.13.1 hoặc 1.14.1)
)
$ErrorActionPreference = 'Stop'
$Installer = (Resolve-Path -LiteralPath $Installer).Path
$PreviousInstaller = (Resolve-Path -LiteralPath $PreviousInstaller).Path
if ((Test-Path 'HKCU:\Software\DGVC') -and -not $Isolated) { throw 'Đã có bản DGVC của người dùng. Chạy nghiệm thu trên tài khoản hoặc máy Windows riêng.' }
if ($ProductionCheck -and -not $Isolated) { throw 'Kiểm bản production phải dùng chế độ cài cô lập' }
if (Test-Path -LiteralPath $TestRoot) { throw 'Thư mục nghiệm thu phải mới để bảo toàn dữ liệu hiện có.' }
New-Item -ItemType Directory -Path $TestRoot | Out-Null
$TestRoot = (Resolve-Path -LiteralPath $TestRoot).Path
$installDir = Join-Path $TestRoot 'Cài đặt DGVC thử nghiệm'
$oldHome = $env:DGVC_TEST_HOME
$oldExe = $env:DGVC_EXECUTABLE
$oldConfirm = $env:DGVC_ACCEPTANCE_CONFIRM
$env:DGVC_ACCEPTANCE_CONFIRM = '1'
$oldNoUpdate = $env:DGVC_NO_UPDATE_CHECK
$oldLocalAppData = $env:LOCALAPPDATA
$oldExpectedVersion = $env:DGVC_EXPECTED_VERSION
$env:DGVC_NO_UPDATE_CHECK = '1'   # nghiệm thu không được bật hộp thoại cập nhật tự động

function Install-TestApp([string]$File) {
  $installArgs = @('/S')
  if ($Isolated) { $installArgs += '/ACCEPTANCE' }
  $installArgs += "/D=$installDir"
  $process = Start-Process -FilePath $File -ArgumentList $installArgs -WindowStyle Hidden -Wait -PassThru
  if ($process.ExitCode -ne 0) { throw "Bộ cài trả mã $($process.ExitCode)" }
  if (-not (Test-Path -LiteralPath (Join-Path $installDir 'DGVC.exe'))) { throw 'Thiếu DGVC.exe sau khi cài' }
  $env:DGVC_EXECUTABLE = Join-Path $installDir 'DGVC.exe'
}

function Run-Test([string]$Script) {
  & node $Script
  if ($LASTEXITCODE -ne 0) { throw "Kiểm thử $Script thất bại ($LASTEXITCODE)" }
}

function Data-Hashes {
  $businessFiles = @(
    Get-ChildItem -LiteralPath (Join-Path $env:DGVC_TEST_HOME 'Documents') -Recurse -File
    Get-Item -LiteralPath (Join-Path $env:DGVC_TEST_HOME 'userData/dgvc-config.json')
    Get-ChildItem -LiteralPath $env:DGVC_TEST_HOME -File
  )
  @($businessFiles | Sort-Object FullName -Unique | ForEach-Object {
    "$($_.FullName) $((Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash)"
  }) -join "`n"
}

function Uninstall-TestApp {
  $before = Data-Hashes
  $uninstaller = Join-Path $installDir 'Go-cai-dat.exe'
  $process = Start-Process -FilePath $uninstaller -ArgumentList '/S', "_?=$installDir" -WindowStyle Hidden -Wait -PassThru
  if ($process.ExitCode -ne 0) { throw "Gỡ cài đặt trả mã $($process.ExitCode)" }
  if (Test-Path -LiteralPath (Join-Path $installDir 'DGVC.exe')) { throw 'Gỡ cài đặt còn DGVC.exe' }
  if ((Data-Hashes) -ne $before) { throw 'Gỡ cài đặt đã làm đổi dữ liệu hoặc bản sao lưu' }
}

function Check-ProductionApp([string]$Version) {
  $env:DGVC_EXPECTED_VERSION = $Version
  @'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const asar = require('@electron/asar');
const { _electron } = require('playwright-core');
const { loadOfficialIssuerKey } = require('./main/licensing/issuerKey');

(async () => {
  const exe = process.env.DGVC_EXECUTABLE;
  const home = process.env.DGVC_TEST_HOME;
  const archive = path.join(path.dirname(exe), 'resources', 'app.asar');
  const read = (name) => asar.extractFile(archive, path.join(...name.split('/'))).toString('utf8');
  assert.equal(JSON.parse(read('package.json')).version, process.env.DGVC_EXPECTED_VERSION);
  assert.equal(require('./package.json').build.appId, 'vn.hakgroup.dgvc', 'App ID của nguồn đóng gói');
  assert.match(read('main/licensing/product.js'), /PRODUCT: 'com\.hakgroup\.dgvc'/);
  const files = asar.listPackage(archive).map((name) => name.split(path.sep).join('/'));
  assert.ok(!files.some((name) => /(?:^|\/)(?:(?:recovery-)?qa-policy\.json|make-qa-license-policy\.js)(?:$|\/)|\.(?:hakkey|haksetup|haklic)$/i.test(name)),
    'ASAR production chứa policy, công cụ hoặc tệp giấy phép chỉ dùng cho thử nghiệm');
  if (process.env.DGVC_EXPECTED_VERSION && process.env.DGVC_REQUIRE_INSTALL_ADMIN === '1') {
    assert.ok(fs.existsSync(path.join(archive + '.unpacked', 'main', 'native', 'InstallAuth.cs')), 'Thiếu bộ xác thực SID trong candidate');
  }
  const installedKey = JSON.parse(read('main/licensing/HAK-PublicKey.jwk'));
  assert.deepEqual([installedKey.kty, installedKey.crv, installedKey.x], ['OKP', 'Ed25519', loadOfficialIssuerKey()]);
  assert.ok(!Object.hasOwn(installedKey, 'd'), 'Khóa đóng gói phải chỉ có thành phần công khai');
  const { DGVC_LICENSE_TEST_KEY, DGVC_QA_ISSUER_PRIVATE, DGVC_LICENSE_DIR, ...env } = process.env;
  const app = await _electron.launch({ executablePath: exe, args: ['--no-sandbox'],
    env: { ...env, DGVC_USER_DATA: path.join(home, 'userData'), DGVC_DOCUMENTS: path.join(home, 'Documents') } });
  try {
    const window = await app.firstWindow();
    await window.locator('#request').waitFor({ timeout: 30000 });
    await window.waitForFunction(() => document.getElementById('request').value.startsWith('HAK4.'));
    assert.equal(await window.evaluate(() => typeof window.dgvc), 'undefined', 'Cổng kích hoạt không được lộ API nghiệp vụ');
    assert.ok(!fs.existsSync(path.join(home, 'userData', 'dgvc-config.json')), 'Chưa kích hoạt thì chưa khởi tạo hồ sơ');
  } finally { await app.close(); }
  console.log(`PRODUCTION GATE OK — DGVC ${process.env.DGVC_EXPECTED_VERSION}, khóa chính thức, chỉ mở màn kích hoạt`);
})().catch((error) => { console.error(error); process.exit(1); });
'@ | node -
  if ($LASTEXITCODE -ne 0) { throw "Kiểm bản production $Version không đạt" }
}

try {
  if ($ProductionCheck) {
    $env:DGVC_TEST_HOME = Join-Path $TestRoot 'Hồ sơ production cô lập'
    $env:LOCALAPPDATA = Join-Path $env:DGVC_TEST_HOME 'LocalAppData'
    $documents = Join-Path $env:DGVC_TEST_HOME 'Documents'
    New-Item -ItemType Directory -Path $documents, $env:LOCALAPPDATA -Force | Out-Null
    $canary = Join-Path $documents 'kiem-tra-giu-tep.txt'
    'DGVC production install canary' | Set-Content -LiteralPath $canary
    $before = (Get-FileHash -LiteralPath $canary -Algorithm SHA256).Hash
    Install-TestApp $PreviousInstaller
    Check-ProductionApp $PreviousVersion
    Install-TestApp $Installer
    $candidateAsar = Join-Path (Split-Path -Parent $Installer) 'win-unpacked/resources/app.asar'
    $installedAsar = Join-Path $installDir 'resources/app.asar'
    $candidateHash = (Get-FileHash -LiteralPath $candidateAsar -Algorithm SHA256).Hash
    if ((Get-FileHash -LiteralPath $installedAsar -Algorithm SHA256).Hash -ne $candidateHash) {
      throw 'ASAR sau khi cài đè không khớp bản production candidate vừa đóng gói'
    }
    $candidateVersion = (Get-Content (Join-Path $PSScriptRoot '../package.json') -Raw | ConvertFrom-Json).version
    $env:DGVC_REQUIRE_INSTALL_ADMIN = '1'
    try { Check-ProductionApp $candidateVersion } finally { Remove-Item Env:DGVC_REQUIRE_INSTALL_ADMIN -ErrorAction SilentlyContinue }
    # TC-64: cài đè trong lúc DGVC.exe đang mở → phải Abort ngay trước khi ghi đè file
    $runningProc = Start-Process -FilePath (Join-Path $installDir 'DGVC.exe') -ArgumentList '--no-sandbox' -PassThru
    try {
      Start-Sleep -Milliseconds 1500
      $blockedProc = Start-Process -FilePath $Installer -ArgumentList '/S', '/ACCEPTANCE', '/MODE=update', "/D=$installDir" -WindowStyle Hidden -Wait -PassThru
      if ($blockedProc.ExitCode -eq 0) { throw 'Bộ cài không chặn khi DGVC.exe đang chạy (TC-64)' }
    } finally {
      if ($runningProc -and -not $runningProc.HasExited) { Stop-Process -Id $runningProc.Id -Force -ErrorAction SilentlyContinue }
    }
    # TC-28: xác minh không rò rỉ bí mật cấp phép ra HKCU hoặc thư mục cài
    $leaks = Get-ChildItem -LiteralPath $installDir -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '\.(hakkey|haksetup|haklic)$|^(?:recovery-)?qa-policy\.json$' }
    if ($leaks) { throw "Phát hiện tệp nhạy cảm trong thư mục cài: $($leaks.FullName -join ', ')" }
    function Uninstall-ProductionCandidate {
      $uninstaller = Join-Path $installDir 'Go-cai-dat.exe'
      $process = Start-Process -FilePath $uninstaller -ArgumentList '/S', "_?=$installDir" -WindowStyle Hidden -Wait -PassThru
      if ($process.ExitCode -ne 0 -or (Test-Path -LiteralPath (Join-Path $installDir 'DGVC.exe'))) { throw 'Gỡ production candidate không đạt' }
      if ((Get-FileHash -LiteralPath $canary -Algorithm SHA256).Hash -ne $before) { throw 'Bộ cài đã đổi tệp thử ngoài thư mục chương trình' }
    }
    Uninstall-ProductionCandidate
    Install-TestApp $Installer
    Check-ProductionApp $candidateVersion
    Uninstall-ProductionCandidate
    'PRODUCTION INSTALL/UPGRADE/UNINSTALL/REINSTALL SMOKE OK — chỉ mở cổng kích hoạt'
    return
  }
  $env:DGVC_TEST_HOME = Join-Path $TestRoot 'Dữ liệu nâng cấp'
  Install-TestApp $PreviousInstaller
  # bản gốc 1.3.2 khởi tạo bằng giao diện cũ (chưa có lựa chọn tài khoản đăng nhập)
  $env:DGVC_SMOKE_LEGACY = '1'
  try { Run-Test (Join-Path $PSScriptRoot 'electron.smoke.js') } finally { Remove-Item Env:DGVC_SMOKE_LEGACY -ErrorAction SilentlyContinue }
  Install-TestApp $Installer
  # Cổng cấp phép HAK v4 trên chính DGVC.exe đã cài (bản nghiệm thu có khóa thử): chưa kích hoạt → chỉ màn kích hoạt; duyệt đúng → mở; từ chối máy/app/yêu cầu khác, hết hạn, sửa file
  Run-Test (Join-Path $PSScriptRoot 'licensing.electron.js')
  Run-Test (Join-Path $PSScriptRoot 'electron.upgrade.js')
  Uninstall-TestApp
  $env:DGVC_TEST_HOME = Join-Path $TestRoot 'Dữ liệu cài mới'
  Install-TestApp $Installer
  Run-Test (Join-Path $PSScriptRoot 'electron.smoke.js')
  Uninstall-TestApp
  'WINDOWS INSTALLER ACCEPTED — cài mới, nâng cấp từ bản cũ có dữ liệu, Excel/PDF, backup/restore, gỡ cài giữ nguyên dữ liệu'
} finally {
  $env:DGVC_TEST_HOME = $oldHome
  $env:DGVC_EXECUTABLE = $oldExe
  $env:DGVC_ACCEPTANCE_CONFIRM = $oldConfirm
  $env:DGVC_NO_UPDATE_CHECK = $oldNoUpdate
  $env:LOCALAPPDATA = $oldLocalAppData
  $env:DGVC_EXPECTED_VERSION = $oldExpectedVersion
}
