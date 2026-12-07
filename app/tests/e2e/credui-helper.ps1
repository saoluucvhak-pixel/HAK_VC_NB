# Trợ lý nghiệm thu: nhập MẬT KHẨU WINDOWS của tài khoản runner QA vào hộp thoại xác thực của ứng dụng
# (CredUIPromptForWindowsCredentials — "Xác thực quản trị bản cài DGVC"), đúng như người dùng thật gõ mật khẩu.
# Không vượt qua cơ chế: ứng dụng vẫn kiểm bằng LogonUser đúng tài khoản đang chạy. Chỉ dùng trên runner CI cô lập.
param([string]$Password, [string]$Log, [string]$Stop, [int]$MaxSeconds = 14400)
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
$ErrorActionPreference = 'Continue'
function W($m) { Add-Content -LiteralPath $Log -Value ("{0:o} {1}" -f (Get-Date), $m) }
function Dump($el, $depth) {
  if ($depth -gt 7) { return }
  $c = $el.Current
  W (("  " * $depth) + "[$($c.ControlType.ProgrammaticName)] name='$($c.Name)' class='$($c.ClassName)' pw=$($c.IsPassword)")
  $kids = $el.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
  foreach ($k in $kids) { Dump $k ($depth + 1) }
}
$root = [System.Windows.Automation.AutomationElement]::RootElement
$deadline = (Get-Date).AddSeconds($MaxSeconds); $seen = @{}
W 'credui-helper started'
while ((Get-Date) -lt $deadline -and -not (Test-Path -LiteralPath $Stop)) {
  try {
    $wins = $root.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition)
    foreach ($w in $wins) {
      $n = $w.Current.Name; $cls = $w.Current.ClassName
      if ($n -notmatch 'Xác thực quản trị bản cài DGVC|Windows Security|Bảo mật Windows|Credential' -and $cls -notmatch 'Credential') { continue }
      $pwCond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::IsPasswordProperty, $true)
      $edit = $w.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $pwCond)
      if (-not $seen.ContainsKey("$($w.Current.NativeWindowHandle)")) { $seen["$($w.Current.NativeWindowHandle)"] = 1; W "found window '$n' class='$cls' passwordEdit=$([bool]$edit)"; Dump $w 0 }
      if (-not $edit) {
        # chọn ô tài khoản hiện tại nếu hộp thoại liệt kê danh sách tài khoản
        $items = $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::ListItem)))
        if ($items.Count -ge 1) { try { $items[0].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select(); W 'selected first account tile' } catch { W "select tile failed: $_" } ; Start-Sleep -Milliseconds 500 }
        $edit = $w.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $pwCond)
      }
      if ($edit) {
        try { $edit.SetFocus() } catch {}
        try { ($edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)).SetValue($Password); W 'password set via ValuePattern' }
        catch { [System.Windows.Forms.SendKeys]::SendWait($Password); W 'password typed via SendKeys' }
        Start-Sleep -Milliseconds 400
        $btnCond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
        $clicked = $false
        foreach ($b in $w.FindAll([System.Windows.Automation.TreeScope]::Descendants, $btnCond)) {
          if ($b.Current.Name -match '^(OK|Submit|Gửi|Đồng ý|Sign in)$' -or $b.Current.AutomationId -eq 'SubmitButton') { try { ($b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)).Invoke(); $clicked = $true; W "clicked '$($b.Current.Name)'" } catch { W "invoke failed: $_" } ; break }
        }
        if (-not $clicked) { [System.Windows.Forms.SendKeys]::SendWait('{ENTER}'); W 'sent ENTER' }
        Start-Sleep -Seconds 2
      }
    }
  } catch { W "loop error: $_" }
  Start-Sleep -Milliseconds 700
}
W 'credui-helper stopped'
