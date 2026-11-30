; Bộ cài DGVC — Đơn giá vận chuyển dăm (HAK Group)
; MỘT bộ cài dùng cho MỌI nhà máy (HAK, HAKQN, ĐH, CNHAK …): đơn vị của máy chọn ở lần mở đầu tiên.
; Cài cho người dùng hiện tại (không cần quyền quản trị). Gỡ cài KHÔNG xóa thư mục dữ liệu (Documents\DGVC_DATA).
; Dựng: makensis /INPUTCHARSET UTF8 installer/dgvc.nsi   (sau khi có dist/win-unpacked từ electron-builder --win dir)
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"

!define APPNAME "Đơn giá vận chuyển dăm"
!define APPKEY  "DGVC"
!define VERSION "1.11.1"
!define SRC     "..\dist\win-unpacked"

Name "${APPNAME}"
OutFile "..\dist\DGVC-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\DGVC"
InstallDirRegKey HKCU "Software\${APPKEY}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "HAK Group · DGVC ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1066 "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=1066 "CompanyName" "HAK Group"
VIAddVersionKey /LANG=1066 "FileDescription" "Bộ cài ${APPNAME}"
VIAddVersionKey /LANG=1066 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1066 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1066 "LegalCopyright" "HAK Group"

!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!define MUI_ABORTWARNING

; Đặt font chữ Segoe UI hiển thị tiếng Việt sắc nét chuẩn Windows
!define MUI_FONT "Segoe UI"
!define MUI_FONTSIZE 9
!define MUI_WELCOMEPAGE_TITLE_FONT "Segoe UI"
!define MUI_WELCOMEPAGE_TITLE_FONTSIZE 12
!define MUI_WELCOMEPAGE_TITLE_FONTSTYLE "700"

!define MUI_WELCOMEPAGE_TITLE "Cài đặt ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "Phần mềm tính đơn giá vận chuyển dăm, bảng xác nhận khối lượng, diễn giải hóa đơn — thay cho Excel + Power Query.$\r$\n$\r$\nBộ cài dùng chung cho mọi nhà máy của HAK Group. Bước sau cho chọn thư mục cài đặt. Khi mở phần mềm, chọn công ty làm việc (mỗi công ty có thư mục dữ liệu riêng) và thư mục dữ liệu (mặc định Documents\DGVC_DATA).$\r$\n$\r$\nChạy không cần Internet."
!define MUI_FINISHPAGE_RUN "$INSTDIR\DGVC.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Mở phần mềm ngay"

!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE DirLeave
!insertmacro MUI_PAGE_DIRECTORY
Page custom ModePageCreate ModePageLeave
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Vietnamese"

; Ghi đè Font hệ thống sang Segoe UI (chuẩn Unicode tiếng Việt)
LangString ^Font ${LANG_VIETNAMESE} "Segoe UI"
LangString ^FontSize ${LANG_VIETNAMESE} "9"

; Chuẩn hóa toàn bộ chuỗi sang tiếng Việt dựng sẵn (NFC), khắc phục lỗi vỡ font do ký tự tổ hợp NFD
LangString ^SetupCaption ${LANG_VIETNAMESE} "Cài đặt $(^Name)"
LangString ^UninstallCaption ${LANG_VIETNAMESE} "Gỡ cài đặt $(^Name)"
LangString ^NextBtn ${LANG_VIETNAMESE} "Tiếp tục >"
LangString ^BackBtn ${LANG_VIETNAMESE} "< Quay lại"
LangString ^InstallBtn ${LANG_VIETNAMESE} "Cài đặt"
LangString ^UninstallBtn ${LANG_VIETNAMESE} "Gỡ cài đặt"
LangString ^CancelBtn ${LANG_VIETNAMESE} "Hủy bỏ"
LangString ^CloseBtn ${LANG_VIETNAMESE} "Đóng"
LangString ^BrowseBtn ${LANG_VIETNAMESE} "Duyệt..."
LangString ^ShowDetailsBtn ${LANG_VIETNAMESE} "Hiện chi tiết"
LangString ^Completed ${LANG_VIETNAMESE} "Hoàn tất"
LangString ^ClickNext ${LANG_VIETNAMESE} "Nhấn Tiếp tục để sang bước kế tiếp."
LangString ^ClickInstall ${LANG_VIETNAMESE} "Nhấn Cài đặt để bắt đầu cài đặt."
LangString ^ClickUninstall ${LANG_VIETNAMESE} "Nhấn Gỡ cài đặt để bắt đầu gỡ bỏ."

LangString MUI_BUTTONTEXT_FINISH ${LANG_VIETNAMESE} "Hoàn tất"
LangString MUI_TEXT_DIRECTORY_TITLE ${LANG_VIETNAMESE} "Chọn thư mục cài đặt"
LangString MUI_TEXT_DIRECTORY_SUBTITLE ${LANG_VIETNAMESE} "Chọn thư mục để cài đặt $(^NameDA)."
LangString MUI_INNERTEXT_DIRECTORY_TOP ${LANG_VIETNAMESE} "Trình cài đặt sẽ cài đặt $(^NameDA) vào thư mục sau.$\r$\n$\r$\nĐể cài đặt vào thư mục khác, nhấn Duyệt và chọn thư mục."
LangString MUI_INNERTEXT_DIRECTORY_DESTINATION ${LANG_VIETNAMESE} "Thư mục cài đặt"
LangString MUI_TEXT_INSTALLING_TITLE ${LANG_VIETNAMESE} "Đang cài đặt"
LangString MUI_TEXT_INSTALLING_SUBTITLE ${LANG_VIETNAMESE} "Vui lòng chờ trong khi $(^NameDA) được cài đặt."
LangString MUI_TEXT_FINISH_TITLE ${LANG_VIETNAMESE} "Cài đặt hoàn tất"
LangString MUI_TEXT_FINISH_SUBTITLE ${LANG_VIETNAMESE} "Đã cài đặt thành công $(^NameDA) trên máy tính của bạn."
LangString MUI_TEXT_FINISH_INFO_TITLE ${LANG_VIETNAMESE} "Hoàn tất Cài đặt $(^NameDA)"
LangString MUI_TEXT_FINISH_INFO_TEXT ${LANG_VIETNAMESE} "$(^NameDA) đã được cài đặt vào máy tính của bạn.$\r$\n$\r$\nNhấn Hoàn tất để đóng trình cài đặt."

LangString MUI_UNTEXT_CONFIRM_TITLE ${LANG_VIETNAMESE} "Gỡ cài đặt $(^NameDA)"
LangString MUI_UNTEXT_CONFIRM_SUBTITLE ${LANG_VIETNAMESE} "Gỡ bỏ $(^NameDA) khỏi máy tính."
LangString MUI_UNTEXT_UNINSTALLING_TITLE ${LANG_VIETNAMESE} "Đang gỡ cài đặt"
LangString MUI_UNTEXT_UNINSTALLING_SUBTITLE ${LANG_VIETNAMESE} "Vui lòng chờ trong khi $(^NameDA) được gỡ bỏ."
LangString MUI_UNTEXT_FINISH_TITLE ${LANG_VIETNAMESE} "Gỡ cài đặt hoàn tất"
LangString MUI_UNTEXT_FINISH_SUBTITLE ${LANG_VIETNAMESE} "Đã gỡ cài đặt $(^NameDA) thành công khỏi máy tính của bạn."
LangString MUI_UNTEXT_FINISH_INFO_TITLE ${LANG_VIETNAMESE} "Hoàn tất Gỡ cài đặt $(^NameDA)"
LangString MUI_UNTEXT_FINISH_INFO_TEXT ${LANG_VIETNAMESE} "$(^NameDA) đã được gỡ khỏi máy tính của bạn.$\r$\n$\r$\nNhấn Hoàn tất để đóng cửa sổ."

Var AcceptanceMode
Var InstallMode
Var ModeNew
Var ModeUpdate
Var Upgrade
Var DirExisted
Var Relaunch

Function .onInit
  StrCpy $AcceptanceMode 0
  StrCpy $Relaunch 0
  ${GetParameters} $R0
  ; /RELAUNCH: cập nhật tự động từ trong phần mềm — cài xong mở lại phần mềm
  ClearErrors
  ${GetOptions} $R0 "/RELAUNCH" $R2
  IfErrors +2 0
    StrCpy $Relaunch 1
  ClearErrors
  ${GetOptions} $R0 "/ACCEPTANCE" $R1
  IfErrors +2 0
    StrCpy $AcceptanceMode 1
  ; Cách cài: máy đã có bản cài → mặc định Cập nhật; chưa có → Cài mới. Có thể truyền /MODE=new hoặc /MODE=update (cài im lặng không hiện trang chọn)
  StrCpy $InstallMode "new"
  IfFileExists "$INSTDIR\DGVC.exe" 0 +2
    StrCpy $InstallMode "update"
  ClearErrors
  ${GetOptions} $R0 "/MODE=" $R1
  IfErrors +4 0
    StrCmp $R1 "new" +2 0
    StrCmp $R1 "update" 0 +2
      StrCpy $InstallMode $R1
  ; phần mềm đang chạy → nhắc đóng trước (tránh ghi đè file đang dùng)
  FindWindow $0 "" "${APPNAME}"
  StrCmp $0 0 +3
    MessageBox MB_OK|MB_ICONEXCLAMATION "Phần mềm đang mở. Hãy đóng phần mềm rồi chạy lại bộ cài." /SD IDOK
    Abort
FunctionEnd

; Trang chọn thư mục cài: kiểm tra ghi được trước khi chép file (bộ cài chạy quyền người dùng, không ghi được Program Files / ổ chỉ đọc)
Function DirLeave
  StrCpy $R8 0
  IfFileExists "$INSTDIR\*.*" dir_present 0
    StrCpy $R8 1
    ClearErrors
    CreateDirectory "$INSTDIR"
  dir_present:
  ClearErrors
  FileOpen $R9 "$INSTDIR\.dgvc-write-test" w
  IfErrors dir_denied 0
  FileClose $R9
  Delete "$INSTDIR\.dgvc-write-test"
  StrCmp $R8 1 0 +2
    RMDir "$INSTDIR"
  Return
  dir_denied:
  StrCmp $R8 1 0 +2
    RMDir "$INSTDIR"
  MessageBox MB_OK|MB_ICONEXCLAMATION "Không ghi được vào thư mục này (thiếu quyền hoặc ổ chỉ đọc).$\r$\n$\r$\nChọn thư mục khác, ví dụ D:\DGVC hoặc thư mục trong ổ người dùng."
  Abort
FunctionEnd

; Trang chọn cách cài: Cài mới = thông tin công ty theo giấy phép; Cập nhật = đối chiếu mã số thuế giấy phép với dữ liệu hiện có
Function ModePageCreate
  IfSilent 0 +2
    Abort
  !insertmacro MUI_HEADER_TEXT "Chọn cách cài đặt" "Cài mới hay cập nhật bản đang dùng."
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateRadioButton} 0 6u 100% 12u "Cài mới"
  Pop $ModeNew
  ${NSD_CreateLabel} 12u 20u 95% 30u "Thông tin công ty trong phần mềm lấy đúng theo giấy phép HAK. Dùng cho máy chưa có dữ liệu, hoặc chuyển sang công ty khác (dữ liệu công ty cũ được giữ nguyên trong thư mục của nó)."
  Pop $0
  ${NSD_CreateRadioButton} 0 58u 100% 12u "Cập nhật thay đổi"
  Pop $ModeUpdate
  ${NSD_CreateLabel} 12u 72u 95% 30u "Giữ dữ liệu đang dùng. Giấy phép phải cùng mã số thuế với công ty đang có dữ liệu trên máy, nếu không Setup sẽ báo rõ lý do và không cho tiếp tục."
  Pop $0
  ${If} $InstallMode == "update"
    ${NSD_Check} $ModeUpdate
  ${Else}
    ${NSD_Check} $ModeNew
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function ModePageLeave
  ${NSD_GetState} $ModeNew $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $InstallMode "new"
  ${Else}
    StrCpy $InstallMode "update"
  ${EndIf}
FunctionEnd

Section "Cài đặt" SecMain
  SetOutPath "$INSTDIR"
  StrCpy $Upgrade 0
  StrCpy $DirExisted 0
  IfFileExists "$INSTDIR\*.*" 0 +2
    StrCpy $DirExisted 1
  IfFileExists "$INSTDIR\DGVC.exe" 0 +2
    StrCpy $Upgrade 1
  RMDir /r "$INSTDIR\resources"
  File /r "${SRC}\*.*"
  File "/oname=dgvc.ico" "..\build\icon.ico"
  WriteUninstaller "$INSTDIR\Go-cai-dat.exe"
  StrCmp $AcceptanceMode 1 acceptance_install
  Delete "$INSTDIR\.dgvc-acceptance"
  ; KÍCH HOẠT HAK v4 ngay trong Setup: chương trình vừa chép tự mở màn kích hoạt (mã yêu cầu mới → mã HAKA4 + file .haksetup) bằng chính bộ xác minh có nhúng khóa công khai HAK.
  ; Cài lại / cài đè cũng phải duyệt lại. Cài im lặng (/S) bỏ qua bước này; khi đó phần mềm đòi kích hoạt ở lần mở đầu tiên.
  IfSilent license_done
  ExecWait '"$INSTDIR\DGVC.exe" --enroll-install --mode=$InstallMode' $0
  StrCmp $0 0 license_done
    ; Không kích hoạt được: cài mới thì gỡ sạch phần vừa chép; cài đè thì giữ bản đang chạy (vẫn bị chặn ở lần mở nếu chưa kích hoạt).
    StrCmp $Upgrade 1 license_failed_upgrade
    ; chỉ xóa cả thư mục khi chính bộ cài đã tạo ra nó; thư mục có sẵn của người dùng chỉ bị gỡ phần chương trình
    StrCmp $DirExisted 1 license_failed_keepdir
    RMDir /r "$INSTDIR"
    Goto license_failed_msg
  license_failed_keepdir:
    RMDir /r "$INSTDIR\resources"
    Delete "$INSTDIR\DGVC.exe"
    Delete "$INSTDIR\Go-cai-dat.exe"
  license_failed_msg:
    MessageBox MB_OK|MB_ICONSTOP "Chưa kích hoạt được nên chưa cài phần mềm. Chạy lại bộ cài và gửi mã yêu cầu cho HAK để được duyệt."
    Abort
  license_failed_upgrade:
    MessageBox MB_OK|MB_ICONEXCLAMATION "Chưa kích hoạt trong lúc cài. Phần mềm vẫn được cập nhật nhưng sẽ yêu cầu kích hoạt khi mở."
  license_done:
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortcut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\DGVC.exe" "" "$INSTDIR\dgvc.ico" 0
  CreateShortcut "$SMPROGRAMS\${APPNAME}\Gỡ cài đặt.lnk" "$INSTDIR\Go-cai-dat.exe" "" "$INSTDIR\dgvc.ico" 0
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\DGVC.exe" "" "$INSTDIR\dgvc.ico" 0
  WriteRegStr HKCU "Software\${APPKEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\${APPKEY}" "Version" "${VERSION}"
  !define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPKEY}"
  WriteRegStr HKCU "${UNINST}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINST}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINST}" "Publisher" "HAK Group"
  WriteRegStr HKCU "${UNINST}" "DisplayIcon" "$INSTDIR\dgvc.ico"
  WriteRegStr HKCU "${UNINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST}" "UninstallString" '"$INSTDIR\Go-cai-dat.exe"'
  WriteRegDWORD HKCU "${UNINST}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINST}" "EstimatedSize" "$0"
  Goto install_done
acceptance_install:
  ; Cài thử tách riêng: không ghi registry hoặc lối tắt của bản người dùng.
  FileOpen $R0 "$INSTDIR\.dgvc-acceptance" w
  FileWrite $R0 "1"
  FileClose $R0
install_done:
  StrCmp $Relaunch 1 0 +2
    Exec '"$INSTDIR\DGVC.exe"'
SectionEnd

Function un.onInit
  StrCpy $AcceptanceMode 0
  IfFileExists "$INSTDIR\.dgvc-acceptance" 0 +2
    StrCpy $AcceptanceMode 1
FunctionEnd

Section "Uninstall"
  StrCmp $AcceptanceMode 1 acceptance_uninstall
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APPKEY}"
  DeleteRegKey HKCU "Software\${APPKEY}"
acceptance_uninstall:
  RMDir /r "$INSTDIR"
  MessageBox MB_OK|MB_ICONINFORMATION "Đã gỡ phần mềm.$\r$\n$\r$\nThư mục DỮ LIỆU (mặc định Documents\DGVC_DATA) và các bản sao lưu vẫn được giữ nguyên — cài lại rồi chọn $\"Dùng thư mục dữ liệu có sẵn$\" để dùng tiếp." /SD IDOK
SectionEnd