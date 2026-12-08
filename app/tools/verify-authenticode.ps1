<#
Kiểm tra chữ ký Authenticode của bộ cài đã ký và ghi SHA-256 trước/sau ký.
Dùng SAU khi ký bằng chứng chỉ được phép (chủ sở hữu chứng chỉ thực hiện ký; script này chỉ kiểm tra, không ký).
  pwsh app/tools/verify-authenticode.ps1 -Path DGVC-Setup-1.13.0.exe -UnsignedSha256 f8c1230a6b87169b8b936f9732a71e9c2bbbfff90ff2ce1cde561d347207b620
Thoát mã 0 chỉ khi chữ ký Valid, có dấu thời gian, và SHA-256 sau ký KHÁC SHA-256 trước ký (ký luôn đổi băm).
#>
param(
  [Parameter(Mandatory = $true)][string]$Path,
  [Parameter(Mandatory = $true)][string]$UnsignedSha256
)
$ErrorActionPreference = 'Stop'
$sig = Get-AuthenticodeSignature -FilePath $Path
$after = (Get-FileHash -Algorithm SHA256 -Path $Path).Hash.ToLower()
$ok = $true
$report = [ordered]@{
  file            = $Path
  status          = [string]$sig.Status
  signer          = if ($sig.SignerCertificate) { $sig.SignerCertificate.Subject } else { '' }
  thumbprint      = if ($sig.SignerCertificate) { $sig.SignerCertificate.Thumbprint } else { '' }
  notAfter        = if ($sig.SignerCertificate) { $sig.SignerCertificate.NotAfter.ToString('o') } else { '' }
  timestamped     = [bool]$sig.TimeStamperCertificate
  sha256Unsigned  = $UnsignedSha256.ToLower()
  sha256Signed    = $after
}
if ($sig.Status -ne 'Valid') { $ok = $false; $report.problem = "Chữ ký không hợp lệ: $($sig.Status)" }
elseif (-not $sig.TimeStamperCertificate) { $ok = $false; $report.problem = 'Thiếu dấu thời gian (timestamp) trên chữ ký' }
elseif ($after -eq $UnsignedSha256.ToLower()) { $ok = $false; $report.problem = 'SHA-256 sau ký trùng trước ký: tệp chưa thực sự được ký' }
$report | ConvertTo-Json
if (-not $ok) { exit 1 }
