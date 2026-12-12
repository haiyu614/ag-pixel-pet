using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace AgPixelPetSensor
{
    internal static class NativeMethods
    {
        public const int WH_KEYBOARD_LL = 13;
        public const int WM_KEYDOWN = 0x0100;
        public const int WM_SYSKEYDOWN = 0x0104;
        public const int VK_LBUTTON = 0x01;
        public const int VK_RBUTTON = 0x02;
        public const int SM_SWAPBUTTON = 23;
        public const int VK_MENU = 0x12;
        public const int VK_LMENU = 0xA4;
        public const int VK_RMENU = 0xA5;
        public const int VK_LWIN = 0x5B;
        public const int VK_RWIN = 0x5C;
        public const uint MONITOR_DEFAULTTONEAREST = 2;
        public const int SW_RESTORE = 9;

        public delegate IntPtr LowLevelKeyboardProc(int nCode, IntPtr wParam, IntPtr lParam);
        public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [StructLayout(LayoutKind.Sequential)]
        public struct KBDLLHOOKSTRUCT
        {
            public uint vkCode;
            public uint scanCode;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct MONITORINFO
        {
            public int cbSize;
            public RECT rcMonitor;
            public RECT rcWork;
            public uint dwFlags;
        }

        [DllImport("user32.dll", SetLastError = true)]
        public static extern IntPtr SetWindowsHookEx(int idHook, LowLevelKeyboardProc lpfn, IntPtr hMod, uint dwThreadId);

        [DllImport("user32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool UnhookWindowsHookEx(IntPtr hhk);

        [DllImport("user32.dll")]
        public static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern IntPtr GetModuleHandle(string lpModuleName);

        [DllImport("user32.dll")]
        public static extern short GetAsyncKeyState(int vKey);

        [DllImport("user32.dll")]
        public static extern int GetSystemMetrics(int nIndex);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

        [DllImport("user32.dll")]
        public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        public static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool GetMonitorInfo(IntPtr hMonitor, ref MONITORINFO lpmi);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool BringWindowToTop(IntPtr hWnd);

        [DllImport("user32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);

        [DllImport("kernel32.dll")]
        public static extern uint GetCurrentThreadId();

        [DllImport("user32.dll")]
        public static extern bool SetProcessDPIAware();
    }

    internal sealed class SensorApp : ApplicationContext
    {
        private readonly object _sync = new object();
        private readonly Queue<long> _keyTimestamps = new Queue<long>();
        private readonly Stopwatch _clock = Stopwatch.StartNew();
        private readonly NativeMethods.LowLevelKeyboardProc _kbProc;
        private readonly System.Windows.Forms.Timer _emitTimer;
        private readonly int _ownPid;
        private IntPtr _hookId = IntPtr.Zero;
        private bool _typingEnabled = true;
        private bool _running = true;

        public SensorApp(bool typingEnabled)
        {
            _ownPid = Process.GetCurrentProcess().Id;
            _typingEnabled = typingEnabled;
            _kbProc = HookCallback;

            if (_typingEnabled)
            {
                InstallKeyboardHook();
            }

            Thread stdinThread = new Thread(ReadCommandsLoop);
            stdinThread.IsBackground = true;
            stdinThread.Start();

            _emitTimer = new System.Windows.Forms.Timer();
            _emitTimer.Interval = 50; // 20Hz lightweight telemetry
            _emitTimer.Tick += OnEmitTick;
            _emitTimer.Start();
        }

        private void InstallKeyboardHook()
        {
            if (_hookId != IntPtr.Zero) return;
            using (Process curProcess = Process.GetCurrentProcess())
            using (ProcessModule curModule = curProcess.MainModule)
            {
                string modName = curModule != null ? curModule.ModuleName : null;
                _hookId = NativeMethods.SetWindowsHookEx(
                    NativeMethods.WH_KEYBOARD_LL,
                    _kbProc,
                    NativeMethods.GetModuleHandle(modName),
                    0
                );
            }
        }

        private void RemoveKeyboardHook()
        {
            if (_hookId == IntPtr.Zero) return;
            NativeMethods.UnhookWindowsHookEx(_hookId);
            _hookId = IntPtr.Zero;
        }

        // Zero-keylogging callback: only records timing of non-Alt/Win keydown pulses.
        private IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
        {
            if (nCode >= 0 && (wParam == (IntPtr)NativeMethods.WM_KEYDOWN || wParam == (IntPtr)NativeMethods.WM_SYSKEYDOWN))
            {
                NativeMethods.KBDLLHOOKSTRUCT info =
                    (NativeMethods.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(NativeMethods.KBDLLHOOKSTRUCT));
                uint vk = info.vkCode;
                if (vk != NativeMethods.VK_MENU &&
                    vk != NativeMethods.VK_LMENU &&
                    vk != NativeMethods.VK_RMENU &&
                    vk != NativeMethods.VK_LWIN &&
                    vk != NativeMethods.VK_RWIN)
                {
                    long now = _clock.ElapsedMilliseconds;
                    lock (_sync)
                    {
                        _keyTimestamps.Enqueue(now);
                        while (_keyTimestamps.Count > 64)
                        {
                            _keyTimestamps.Dequeue();
                        }
                    }
                }
            }
            return NativeMethods.CallNextHookEx(_hookId, nCode, wParam, lParam);
        }

        private void OnEmitTick(object sender, EventArgs e)
        {
            if (!_running) return;
            try
            {
                bool altHeld = (NativeMethods.GetAsyncKeyState(NativeMethods.VK_MENU) & 0x8000) != 0;
                int primaryBtn = NativeMethods.GetSystemMetrics(NativeMethods.SM_SWAPBUTTON) != 0
                    ? NativeMethods.VK_RBUTTON
                    : NativeMethods.VK_LBUTTON;
                bool lmbDown = (NativeMethods.GetAsyncKeyState(primaryBtn) & 0x8000) != 0;

                IntPtr fg = NativeMethods.GetForegroundWindow();
                bool fgIsAntigravity = false;
                bool isFullscreen = false;
                string procName = "";
                string title = "";

                if (fg != IntPtr.Zero)
                {
                    uint pid;
                    NativeMethods.GetWindowThreadProcessId(fg, out pid);
                    if ((int)pid != _ownPid)
                    {
                        title = GetWindowTitle(fg);
                        procName = GetProcessNameSafe((int)pid);
                        fgIsAntigravity = IsAntigravityWindow(procName, title);
                        if (!fgIsAntigravity)
                        {
                            isFullscreen = CheckFullscreen(fg);
                        }
                    }
                }

                long now = _clock.ElapsedMilliseconds;
                int recentKeys = 0;
                long lastKeyAge = 99999;

                lock (_sync)
                {
                    while (_keyTimestamps.Count > 0 && now - _keyTimestamps.Peek() > 1500)
                    {
                        _keyTimestamps.Dequeue();
                    }
                    recentKeys = _keyTimestamps.Count;
                    if (recentKeys > 0)
                    {
                        long[] arr = _keyTimestamps.ToArray();
                        lastKeyAge = now - arr[arr.Length - 1];
                    }
                }

                bool typingActive = _typingEnabled && fgIsAntigravity && recentKeys > 0 && lastKeyAge <= 2200;
                double typingRate = _typingEnabled ? Math.Round(recentKeys / 1.5, 2) : 0.0;

                string line = string.Format(
                    System.Globalization.CultureInfo.InvariantCulture,
                    "{{\"altHeld\":{0},\"lmbDown\":{1},\"fgAntigravity\":{2},\"typingActive\":{3},\"typingRate\":{4:F2},\"fullscreen\":{5}}}",
                    altHeld ? "true" : "false",
                    lmbDown ? "true" : "false",
                    fgIsAntigravity ? "true" : "false",
                    typingActive ? "true" : "false",
                    typingRate,
                    isFullscreen ? "true" : "false"
                );
                Console.Out.WriteLine(line);
                Console.Out.Flush();
            }
            catch
            {
                // Keep telemetry loop resilient
            }
        }

        private static string GetWindowTitle(IntPtr hWnd)
        {
            StringBuilder sb = new StringBuilder(256);
            NativeMethods.GetWindowText(hWnd, sb, sb.Capacity);
            return sb.ToString();
        }

        private static string GetClassNameSafe(IntPtr hWnd)
        {
            StringBuilder sb = new StringBuilder(128);
            NativeMethods.GetClassName(hWnd, sb, sb.Capacity);
            return sb.ToString();
        }

        private static string GetProcessNameSafe(int pid)
        {
            try
            {
                using (Process p = Process.GetProcessById(pid))
                {
                    return p.ProcessName ?? "";
                }
            }
            catch
            {
                return "";
            }
        }

        private static bool IsAntigravityWindow(string procName, string title)
        {
            string p = (procName ?? "").ToLowerInvariant();
            string t = (title ?? "").ToLowerInvariant();

            // Exclude our own pet overlay/simulator
            if (t.Contains("ag pixel pet") || t.Contains("ag-pixel-pet"))
            {
                return false;
            }
            if (p.Contains("antigravity"))
            {
                return true;
            }
            if (t.Contains("antigravity") && !p.Contains("chrome") && !p.Contains("msedge") && !p.Contains("firefox"))
            {
                return true;
            }
            return false;
        }

        private static bool CheckFullscreen(IntPtr hWnd)
        {
            string cls = GetClassNameSafe(hWnd);
            if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd")
            {
                return false;
            }
            NativeMethods.RECT rect;
            if (!NativeMethods.GetWindowRect(hWnd, out rect))
            {
                return false;
            }
            IntPtr mon = NativeMethods.MonitorFromWindow(hWnd, NativeMethods.MONITOR_DEFAULTTONEAREST);
            if (mon == IntPtr.Zero) return false;
            NativeMethods.MONITORINFO mi = new NativeMethods.MONITORINFO();
            mi.cbSize = Marshal.SizeOf(typeof(NativeMethods.MONITORINFO));
            if (!NativeMethods.GetMonitorInfo(mon, ref mi))
            {
                return false;
            }
            bool coversWidth = rect.Left <= mi.rcMonitor.Left + 2 && rect.Right >= mi.rcMonitor.Right - 2;
            bool coversHeight = rect.Top <= mi.rcMonitor.Top + 2 && rect.Bottom >= mi.rcMonitor.Bottom - 2;
            return coversWidth && coversHeight;
        }

        private static bool FocusAntigravityWindow()
        {
            IntPtr target = IntPtr.Zero;
            NativeMethods.EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
            {
                if (!NativeMethods.IsWindowVisible(hWnd)) return true;
                string title = GetWindowTitle(hWnd);
                if (string.IsNullOrEmpty(title)) return true;
                uint pid;
                NativeMethods.GetWindowThreadProcessId(hWnd, out pid);
                string proc = GetProcessNameSafe((int)pid);
                if (IsAntigravityWindow(proc, title))
                {
                    target = hWnd;
                    return false;
                }
                return true;
            }, IntPtr.Zero);

            if (target == IntPtr.Zero) return false;

            if (NativeMethods.IsIconic(target))
            {
                NativeMethods.ShowWindow(target, NativeMethods.SW_RESTORE);
            }

            IntPtr fg = NativeMethods.GetForegroundWindow();
            uint fgThread = 0;
            if (fg != IntPtr.Zero)
            {
                uint dummy;
                fgThread = NativeMethods.GetWindowThreadProcessId(fg, out dummy);
            }
            uint curThread = NativeMethods.GetCurrentThreadId();
            bool attached = false;
            if (fgThread != 0 && fgThread != curThread)
            {
                attached = NativeMethods.AttachThreadInput(curThread, fgThread, true);
            }
            NativeMethods.BringWindowToTop(target);
            NativeMethods.SetForegroundWindow(target);
            if (attached)
            {
                NativeMethods.AttachThreadInput(curThread, fgThread, false);
            }
            return true;
        }

        private void ReadCommandsLoop()
        {
            try
            {
                string line;
                while ((line = Console.In.ReadLine()) != null)
                {
                    string trimmed = line.Trim();
                    if (trimmed == "quit")
                    {
                        _running = false;
                        ExitThread();
                        break;
                    }
                    if (trimmed == "focus_antigravity")
                    {
                        FocusAntigravityWindow();
                    }
                    else if (trimmed == "typing:on")
                    {
                        _typingEnabled = true;
                        InstallKeyboardHook();
                    }
                    else if (trimmed == "typing:off")
                    {
                        _typingEnabled = false;
                        RemoveKeyboardHook();
                        lock (_sync)
                        {
                            _keyTimestamps.Clear();
                        }
                    }
                }
            }
            catch
            {
                // stdin closed
            }
            finally
            {
                _running = false;
                ExitThread();
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                _emitTimer.Stop();
                _emitTimer.Dispose();
                RemoveKeyboardHook();
            }
            base.Dispose(disposing);
        }
    }

    internal static class Program
    {
        [STAThread]
        private static void Main(string[] args)
        {
            try { NativeMethods.SetProcessDPIAware(); } catch { }
            bool typingEnabled = true;
            for (int i = 0; i < args.Length; i++)
            {
                if (args[i] == "--no-typing") typingEnabled = false;
            }
            Application.Run(new SensorApp(typingEnabled));
        }
    }
}
