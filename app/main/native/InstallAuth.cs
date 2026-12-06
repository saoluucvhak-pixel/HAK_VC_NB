using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;

// Tham chiếu HAK_BAOCAONGAY 4f325235, desktop-app/licensing/InstallAuth.cs.
// Xác thực quản trị bản cài bằng tài khoản Windows (HAK Group V3.3 §08, "cơ chế xác thực OS đáng tin cậy").
// Hiện hộp thoại thông tin đăng nhập của Windows, CHỈ nhận đúng tài khoản Windows đang chạy ứng dụng (đối chiếu SID sau LogonUser).
// Không lưu mật khẩu, không nhận mật khẩu qua tham số dòng lệnh, không có mật khẩu mặc định. Tài khoản không có mật khẩu
// (Windows chặn đăng nhập mật khẩu trống) hoặc chỉ dùng PIN/sinh trắc không xác minh được → từ chối (fail closed).
public static class InstallAuth
{
    private const int CREDUIWIN_ENUMERATE_CURRENT_USER = 0x200;
    private const int ERROR_CANCELLED = 1223;
    private const int ERROR_LOGON_FAILURE = 1326;
    private const int LOGON32_LOGON_INTERACTIVE = 2;
    private const int LOGON32_PROVIDER_DEFAULT = 0;
    private const int MaxAttempts = 3;

    // Mục đích hợp lệ -> nội dung hiển thị. Tham số lạ bị từ chối, không đưa văn bản bất kỳ vào hộp thoại.
    private static readonly Dictionary<string, string> Purposes = new Dictionary<string, string>
    {
        { "install.bootstrap", "đăng ký quản trị bản cài" },
        { "company.change", "đổi công ty của bản cài" },
        { "company.add", "thêm hồ sơ công ty" },
        { "company.import", "nhập sổ công ty" },
        { "company.relink", "tìm lại thư mục dữ liệu công ty" },
        { "company.remove", "gỡ hồ sơ công ty khỏi danh sách" },
        { "data.changeFolder", "đổi thư mục lưu trữ dữ liệu" },
        { "data.restore", "khôi phục dữ liệu từ sao lưu" },
        { "archive.manage", "lưu trữ hoặc mở lại năm dữ liệu" },
        { "storage.migrate", "chuyển đổi định dạng kho dữ liệu" },
        { "period.lock", "khóa hoặc mở khóa kỳ tính" },
        { "license.renew", "gia hạn hoặc cập nhật giấy phép" },
        { "auth.manage", "thay đổi chế độ đăng nhập hoặc đặt lại mật khẩu" },
    };

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct CREDUI_INFO
    {
        public int cbSize;
        public IntPtr hwndParent;
        public string pszMessageText;
        public string pszCaptionText;
        public IntPtr hbmBanner;
    }

    [DllImport("credui.dll", CharSet = CharSet.Unicode)]
    private static extern int CredUIPromptForWindowsCredentials(ref CREDUI_INFO uiInfo, int authError, ref uint authPackage,
        IntPtr inAuthBuffer, uint inAuthBufferSize, out IntPtr outAuthBuffer, out uint outAuthBufferSize, [MarshalAs(UnmanagedType.Bool)] ref bool save, int flags);

    [DllImport("credui.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredUnPackAuthenticationBuffer(int flags, IntPtr authBuffer, uint authBufferSize,
        StringBuilder userName, ref int maxUserName, StringBuilder domainName, ref int maxDomainName,
        StringBuilder password, ref int maxPassword);

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool LogonUser(string user, string domain, string password, int logonType, int provider, out IntPtr token);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr handle);

    [DllImport("ole32.dll")]
    private static extern void CoTaskMemFree(IntPtr pointer);

    internal static bool IsKnownPurpose(string purpose)
    {
        return purpose != null && Purposes.ContainsKey(purpose);
    }

    // Return a SID only after a fresh Windows credential check for the current principal.
    public static string VerifySid(string purpose)
    {
        if (!IsKnownPurpose(purpose)) throw new ArgumentException("Mục đích xác thực không hợp lệ.");
        var info = new CREDUI_INFO
        {
            cbSize = Marshal.SizeOf(typeof(CREDUI_INFO)),
            pszCaptionText = "Xác thực quản trị bản cài DGVC",
            pszMessageText = "Nhập mật khẩu Windows của bạn để " + Purposes[purpose] + "."
        };
        int error = 0;
        for (int attempt = 0; attempt < MaxAttempts; attempt++)
        {
            uint package = 0;
            bool save = false;
            IntPtr output;
            uint outputSize;
            int result = CredUIPromptForWindowsCredentials(ref info, error, ref package, IntPtr.Zero, 0,
                out output, out outputSize, ref save, CREDUIWIN_ENUMERATE_CURRENT_USER);
            if (result == ERROR_CANCELLED) return null;
            if (result != 0) throw new InvalidOperationException("Không mở được hộp thoại xác thực Windows (mã " + result + ").");
            try
            {
                if (CheckCurrentUser(output, outputSize))
                {
                    using (var current = WindowsIdentity.GetCurrent())
                        return current.User == null ? null : current.User.Value;
                }
            }
            finally
            {
                Wipe(output, outputSize);
                CoTaskMemFree(output);
            }
            error = ERROR_LOGON_FAILURE; // hiện lại hộp thoại với thông báo sai mật khẩu
        }
        return null;
    }

    /// <summary>Xác thực tên/domain/mật khẩu bằng LogonUser và chỉ chấp nhận ĐÚNG tài khoản Windows đang chạy ứng dụng.
    /// internal để lệnh QA của CI kiểm tra cùng một đường xử lý với hộp thoại thật (không có đường riêng cho test).</summary>
    public static bool CheckLogon(string userName, string domainName, string password)
    {
        if (string.IsNullOrEmpty(userName) || string.IsNullOrEmpty(password)) return false; // không chấp nhận mật khẩu trống
        IntPtr token;
        // CredUnPackAuthenticationBuffer thường trả "MAY\\nguoidung" trong ô tên và để trống ô domain; LogonUser cần tách riêng
        // (trừ dạng UPN user@domain, khi đó domain phải là null). Tài khoản cục bộ không có domain thì dùng ".".
        if (string.IsNullOrEmpty(domainName))
        {
            domainName = null;
            int slash = userName.IndexOf('\\');
            if (slash > 0) { domainName = userName.Substring(0, slash); userName = userName.Substring(slash + 1); }
            else if (userName.IndexOf('@') < 0) domainName = ".";
        }
        if (!LogonUser(userName, domainName, password, LOGON32_LOGON_INTERACTIVE, LOGON32_PROVIDER_DEFAULT, out token)) return false;
        try
        {
            using (var logged = new WindowsIdentity(token))
            using (var current = WindowsIdentity.GetCurrent())
                return logged.User != null && logged.User.Equals(current.User);
        }
        finally { CloseHandle(token); }
    }

    private static bool CheckCurrentUser(IntPtr buffer, uint size)
    {
        int userMax = 513, domainMax = 256, passwordMax = 256;
        var user = new StringBuilder(userMax);
        var domain = new StringBuilder(domainMax);
        var password = new StringBuilder(passwordMax);
        try
        {
            if (!CredUnPackAuthenticationBuffer(0, buffer, size, user, ref userMax, domain, ref domainMax, password, ref passwordMax)) return false;
            if (password.Length == 0) return false; // không chấp nhận mật khẩu trống
            return CheckLogon(user.ToString(), domain.Length == 0 ? null : domain.ToString(), password.ToString());
        }
        finally
        {
            // StringBuilder không bảo đảm xóa vùng nhớ đã cấp; ghi đè nội dung để giảm thời gian tồn tại của mật khẩu.
            password.Clear();
            password.Append('\0', passwordMax > 0 ? Math.Min(passwordMax, 256) : 0);
            password.Clear();
        }
    }

    private static void Wipe(IntPtr buffer, uint size)
    {
        if (buffer == IntPtr.Zero) return;
        for (int i = 0; i < size; i++) Marshal.WriteByte(buffer, i, 0);
    }
}
