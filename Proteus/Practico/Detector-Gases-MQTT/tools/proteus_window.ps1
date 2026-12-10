param(
    [ValidateSet("Focus", "Start", "Stop", "Capture", "Close")]
    [string]$Action = "Capture",
    [string]$Title = "Detector_Gases_MQTT",
    [string]$Output = ""
)

$ErrorActionPreference = "Stop"
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class MineSafeWindow {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT rect);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint flags);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
    public struct RECT { public int Left, Top, Right, Bottom; }
}
"@

$matches = @(Get-Process PDS -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowTitle -like "$Title*" })
if ($matches.Count -ne 1) {
    throw "Se esperaba una ventana de Proteus con titulo '$Title'; encontradas: $($matches.Count)."
}
$process = $matches[0]
$h = $process.MainWindowHandle
if ($Action -eq "Close") {
    [MineSafeWindow]::PostMessage($h, 0x0010, [IntPtr]::Zero, [IntPtr]::Zero) | Out-Null
    return
}

[MineSafeWindow]::ShowWindow($h, 3) | Out-Null
$foreground = [MineSafeWindow]::GetForegroundWindow()
[uint32]$unused = 0
$from = [MineSafeWindow]::GetWindowThreadProcessId($foreground, [ref]$unused)
$to = [MineSafeWindow]::GetWindowThreadProcessId($h, [ref]$unused)
[MineSafeWindow]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero)
try {
    [MineSafeWindow]::AttachThreadInput($from, $to, $true) | Out-Null
    [MineSafeWindow]::BringWindowToTop($h) | Out-Null
    [MineSafeWindow]::SetForegroundWindow($h) | Out-Null
} finally {
    [MineSafeWindow]::AttachThreadInput($from, $to, $false) | Out-Null
    [MineSafeWindow]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
}

if ([MineSafeWindow]::GetForegroundWindow() -ne $h) {
    throw "Proteus no obtuvo el foco; no se enviaron teclas."
}
if ($Action -eq "Start" -or $Action -eq "Stop") {
    if ($Action -eq "Stop") {
        [MineSafeWindow]::keybd_event(0x10, 0, 0, [UIntPtr]::Zero)
    }
    [MineSafeWindow]::keybd_event(0x7B, 0, 0, [UIntPtr]::Zero)
    [MineSafeWindow]::keybd_event(0x7B, 0, 2, [UIntPtr]::Zero)
    if ($Action -eq "Stop") {
        [MineSafeWindow]::keybd_event(0x10, 0, 2, [UIntPtr]::Zero)
    }
    Write-Output "Tecla enviada a '$($process.MainWindowTitle)'. Verificar resultado con la sonda MQTT."
}

if ($Output) {
    Add-Type -AssemblyName System.Drawing
    $rect = New-Object MineSafeWindow+RECT
    [MineSafeWindow]::GetWindowRect($h, [ref]$rect) | Out-Null
    if ([MineSafeWindow]::IsIconic($h)) { throw "La ventana esta minimizada." }
    $bitmap = New-Object System.Drawing.Bitmap ($rect.Right - $rect.Left), ($rect.Bottom - $rect.Top)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $dc = $graphics.GetHdc()
    try {
        if (-not [MineSafeWindow]::PrintWindow($h, $dc, 2)) { throw "Fallo PrintWindow." }
    } finally {
        $graphics.ReleaseHdc($dc)
    }
    try {
        $bitmap.Save([System.IO.Path]::GetFullPath($Output), [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $graphics.Dispose()
        $bitmap.Dispose()
    }
    Write-Output $Output
}
