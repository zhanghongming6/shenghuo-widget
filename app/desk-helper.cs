using System;
using System.IO;
using System.Text;
using System.Threading;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;

// Ultra-lightweight native Win32 desktop-widget pin helper (~10 KB, ~14 MB RAM, <90 ms startup)
// Uses the Rainmeter 24H2/26H2 sentinel + Show Desktop backmost-topmost technique so the desktop
// widget survives bottom-right "Show Desktop", Win+D, Win+M, and clicking desktop, while staying
// strictly beneath real application windows when normal apps are active.
public static class DeskHelper {
  public delegate bool EnumProc(IntPtr h, IntPtr lp);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct MSG {
    public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam;
    public uint time; public POINT pt;
  }

  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr lp);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string c, string n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string n);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int idx);
  [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h, int idx, int val);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int nIndex);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(
    int ex, string cls, string title, uint style, int x, int y, int w, int h,
    IntPtr parent, IntPtr menu, IntPtr inst, IntPtr param);
  [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool PeekMessage(out MSG msg, IntPtr h, uint min, uint max, uint remove);
  [DllImport("user32.dll")] static extern bool TranslateMessage(ref MSG msg);
  [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref MSG msg);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int val, int size);

  static readonly IntPtr HWND_TOP = IntPtr.Zero;
  static readonly IntPtr HWND_BOTTOM = new IntPtr(1);
  static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
  static readonly IntPtr HWND_NOTOPMOST = new IntPtr(-2);

  const uint SWP_NOSIZE = 0x0001;
  const uint SWP_NOMOVE = 0x0002;
  const uint SWP_NOZORDER = 0x0004;
  const uint SWP_NOACTIVATE = 0x0010;
  const uint SWP_FRAMECHANGED = 0x0020;
  const uint SWP_SHOWWINDOW = 0x0040;
  const int SW_SHOWNOACTIVATE = 4;
  const uint PM_REMOVE = 0x0001;

  static readonly object gPinLock = new object();
  static readonly List<long> gPinnedHwnds = new List<long>();
  static readonly HashSet<long> gElevatedHwnds = new HashSet<long>();
  static volatile bool gRunning = true;

  static void AddPinned(long val) {
    if (val == 0) return;
    lock (gPinLock) {
      if (!gPinnedHwnds.Contains(val)) gPinnedHwnds.Add(val);
    }
  }

  static void RemovePinned(long val) {
    lock (gPinLock) {
      if (val == 0) {
        gPinnedHwnds.Clear();
        gElevatedHwnds.Clear();
      } else {
        gPinnedHwnds.Remove(val);
        gElevatedHwnds.Remove(val);
      }
    }
  }

  static long[] SnapshotPinned() {
    lock (gPinLock) {
      return gPinnedHwnds.ToArray();
    }
  }

  static bool ContainsHwnd(long[] list, IntPtr h) {
    long v = h.ToInt64();
    for (int i = 0; i < list.Length; i++) {
      if (list[i] == v) return true;
    }
    return false;
  }

  static bool IsTopMost(IntPtr h) {
    return (GetWindowLong(h, -20) & 0x00000008) != 0; // WS_EX_TOPMOST
  }

  static bool IsToolOrNoActivate(IntPtr h) {
    int ex = GetWindowLong(h, -20);
    return (ex & 0x00000080) != 0 || (ex & 0x08000000) != 0; // WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE
  }

  static bool IsCloaked(IntPtr h) {
    int val = 0;
    return DwmGetWindowAttribute(h, 14, out val, 4) == 0 && val != 0;
  }

  static string GetClass(IntPtr h) {
    var sb = new StringBuilder(64);
    GetClassName(h, sb, 64);
    return sb.ToString();
  }

  static bool IsDesktopWin(IntPtr h) {
    if (h == IntPtr.Zero) return false;
    string c = GetClass(h);
    if (c == "Progman") return true;
    if (c == "WorkerW") {
      if (FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) return true;
      RECT r;
      if (IsWindowVisible(h) && GetWindowRect(h, out r)) {
        int sw = GetSystemMetrics(0);
        int sh = GetSystemMetrics(1);
        if ((r.R - r.L) >= sw - 20 && (r.B - r.T) >= sh - 80) return true;
      }
    }
    return false;
  }

  static bool IsShellChrome(IntPtr h) {
    string c = GetClass(h);
    return c == "Progman" || c == "WorkerW" || c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd"
      || c == "NotifyIconOverflowWindow" || c == "Windows.UI.Core.CoreWindow"
      || c == "XamlExplorerHostIslandWindow" || (c == "ApplicationFrameWindow" && GetWindowTextLength(h) == 0);
  }

  static IntPtr FindDesktopHost() {
    IntPtr prog = FindWindow("Progman", null);
    if (prog != IntPtr.Zero && FindWindowEx(prog, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) return prog;
    IntPtr found = IntPtr.Zero;
    EnumWindows((w, lp) => {
      if (GetClass(w) == "WorkerW" && FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) {
        found = w;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found != IntPtr.Zero ? found : prog;
  }

  static bool IsDesktopAbove(IntPtr target) {
    if (target == IntPtr.Zero) return false;
    IntPtr cur = GetWindow(target, 3); // GW_HWNDPREV (upward toward top)
    int guard = 0;
    while (cur != IntPtr.Zero && guard++ < 500) {
      if (IsWindowVisible(cur) && IsDesktopWin(cur)) return true;
      cur = GetWindow(cur, 3);
    }
    return false;
  }

  // Place widget above Raised Desktop (Show Desktop mode on Win11 24H2/26H2) by temporarily entering
  // the TOPMOST band and immediately anchoring right behind the backmost other TOPMOST window
  // (e.g., taskbar / top info bar), matching Rainmeter's PrepareHelperWindow algorithm.
  static void ElevateAboveRaisedDesktop(IntPtr h, IntPtr desk, long[] pinnedList) {
    if (!IsTopMost(h)) {
      SetWindowPos(h, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }
    lock (gPinLock) { gElevatedHwnds.Add(h.ToInt64()); }

    if (desk != IntPtr.Zero) {
      IntPtr cur = GetWindow(desk, 3); // walk UP from desktop toward top
      int guard = 0;
      while (cur != IntPtr.Zero && guard++ < 500) {
        if (cur != h && !ContainsHwnd(pinnedList, cur) && IsTopMost(cur)) {
          // Already anchored directly beneath this backmost topmost window -> no-op
          if (GetWindow(h, 3) == cur) return;
          if (SetWindowPos(h, cur, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)) {
            return;
          }
        }
        cur = GetWindow(cur, 3);
      }
    }
    // Fallback if no other topmost window accepted insertion
    SetWindowPos(h, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
  }

  static IntPtr FindLowestRealAppAbove(IntPtr desk, IntPtr target, IntPtr sentinel, long[] pinnedList) {
    if (desk == IntPtr.Zero) return IntPtr.Zero;
    IntPtr cur = GetWindow(desk, 3); // walk UP from desktop toward top
    int guard = 0;
    while (cur != IntPtr.Zero && guard++ < 500) {
      if (cur != target && cur != sentinel && !ContainsHwnd(pinnedList, cur) && IsWindowVisible(cur) && !IsIconic(cur) && !IsTopMost(cur) && !IsToolOrNoActivate(cur) && !IsCloaked(cur) && !IsShellChrome(cur)) {
        if (GetWindowTextLength(cur) > 0) {
          RECT r;
          if (GetWindowRect(cur, out r) && (r.R - r.L) >= 120 && (r.B - r.T) >= 80) {
            return cur;
          }
        }
      }
      cur = GetWindow(cur, 3);
    }
    return IntPtr.Zero;
  }

  static void ApplyToolWinStyle(IntPtr h) {
    if (h == IntPtr.Zero || !IsWindow(h)) return;
    int ex = GetWindowLong(h, -20);
    int next = (ex | 0x00000080) & (~0x00040000); // +WS_EX_TOOLWINDOW -WS_EX_APPWINDOW
    if (next != ex) {
      SetWindowLong(h, -20, next);
      SetWindowPos(h, IntPtr.Zero, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
    }
  }

  static bool ParentAlive(int pid) {
    if (pid <= 0) return true;
    try { using (var p = Process.GetProcessById(pid)) { return !p.HasExited; } } catch { return false; }
  }

  static void PumpMessages() {
    MSG msg;
    int limit = 0;
    while (limit++ < 32 && PeekMessage(out msg, IntPtr.Zero, 0, 0, PM_REMOVE)) {
      TranslateMessage(ref msg);
      DispatchMessage(ref msg);
    }
  }

  static void ReadCommands() {
    try {
      string line;
      while (gRunning && (line = Console.ReadLine()) != null) {
        line = line.Trim();
        if (line.Length == 0) continue;
        string[] parts = line.Split(' ');
        string cmd = parts[0].ToUpperInvariant();
        if (cmd == "QUIT") { gRunning = false; break; }
        long val = 0;
        if (parts.Length >= 2) long.TryParse(parts[1], out val);
        IntPtr h = new IntPtr(val);
        if (cmd == "TOOLWIN" && h != IntPtr.Zero) {
          ApplyToolWinStyle(h);
        } else if (cmd == "PIN" && h != IntPtr.Zero) {
          ApplyToolWinStyle(h);
          AddPinned(val);
        } else if (cmd == "UNPIN") {
          RemovePinned(val);
        } else if (cmd == "BOTTOM" && h != IntPtr.Zero) {
          ApplyToolWinStyle(h);
          IntPtr desk = FindDesktopHost();
          long[] snap = SnapshotPinned();
          IntPtr lowest = FindLowestRealAppAbove(desk, h, IntPtr.Zero, snap);
          if (lowest != IntPtr.Zero) SetWindowPos(h, lowest, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
          else SetWindowPos(h, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }
      }
    } catch {}
    gRunning = false;
  }

  public static void Main(string[] args) {
    int parentPid = 0;
    if (args.Length >= 1) int.TryParse(args[0], out parentPid);
    if (args.Length >= 2) {
      long initHwnd = 0;
      if (long.TryParse(args[1], out initHwnd) && initHwnd != 0) {
        ApplyToolWinStyle(new IntPtr(initHwnd));
        AddPinned(initHwnd);
      }
    }

    // Create a 1x1 off-screen bottom-anchored sentinel window to accurately detect Windows 11 24H2/26H2
    // "Show Desktop" (Raised Desktop) state whenever Progman/WorkerW rises above HWND_BOTTOM.
    string sentinelTitle = "SH_DeskSentinel_" + Process.GetCurrentProcess().Id;
    IntPtr sentinel = CreateWindowEx(
      0x08000080, // WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE
      "STATIC",
      sentinelTitle,
      0x80000000u, // WS_POPUP
      -32000, -32000, 1, 1,
      IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
    if (sentinel != IntPtr.Zero) {
      ShowWindow(sentinel, SW_SHOWNOACTIVATE);
      SetWindowPos(sentinel, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }

    var reader = new Thread(ReadCommands);
    reader.IsBackground = true;
    reader.Start();

    int tick = 0;
    try {
      while (gRunning) {
        PumpMessages();
        if ((++tick % 40) == 0 && !ParentAlive(parentPid)) break;

        long[] pinned = SnapshotPinned();
        if (pinned.Length > 0) {
          IntPtr desk = FindDesktopHost();
          bool inShowDesktop = false;
          if (sentinel != IntPtr.Zero && desk != IntPtr.Zero && IsWindowVisible(desk)) {
            if (!IsWindowVisible(sentinel)) ShowWindow(sentinel, SW_SHOWNOACTIVATE);
            inShowDesktop = (FindWindowEx(IntPtr.Zero, desk, "STATIC", sentinelTitle) != IntPtr.Zero)
              || IsDesktopAbove(sentinel);
            if (!inShowDesktop) {
              // Keep sentinel anchored right above desktop (HWND_BOTTOM) when not in Show Desktop
              IntPtr belowSent = GetWindow(sentinel, 2); // GW_HWNDNEXT
              if (belowSent != IntPtr.Zero && belowSent != desk && !IsDesktopWin(belowSent)) {
                SetWindowPos(sentinel, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
              }
            }
          }

          IntPtr fg = GetForegroundWindow();
          for (int i = 0; i < pinned.Length; i++) {
            long raw = pinned[i];
            IntPtr h = new IntPtr(raw);
            if (!IsWindow(h)) {
              RemovePinned(raw);
              continue;
            }
            // If Windows Show Desktop / Win+M minimized or hid our pinned desktop widget, restore without stealing focus
            if (IsIconic(h) || !IsWindowVisible(h)) {
              ShowWindow(h, SW_SHOWNOACTIVATE);
            }

            if (inShowDesktop) {
              // Bottom-right "Show Desktop" or Win+D is active (Raised Desktop on Win11 24H2/26H2):
              // Keep widget visibly above the raised desktop while staying beneath taskbar & top bar.
              ElevateAboveRaisedDesktop(h, desk, pinned);
            } else {
              // Normal desktop state (exited Show Desktop or regular apps active):
              // Immediately release temporary Show Desktop TOPMOST elevation so real apps cover widget cleanly.
              bool wasElevated;
              lock (gPinLock) { wasElevated = gElevatedHwnds.Contains(raw); }
              if (wasElevated || IsTopMost(h)) {
                SetWindowPos(h, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
                lock (gPinLock) { gElevatedHwnds.Remove(raw); }
              }

              if (fg != h) {
                bool deskAbove = IsDesktopAbove(h);
                IntPtr lowestApp = FindLowestRealAppAbove(desk, h, sentinel, pinned);
                if (IsDesktopWin(fg) || deskAbove || lowestApp == IntPtr.Zero) {
                  IntPtr above = GetWindow(h, 3);
                  bool needRaise = deskAbove || (above != IntPtr.Zero && !ContainsHwnd(pinned, above) && !IsTopMost(above) && IsWindowVisible(above) && !IsCloaked(above));
                  if (needRaise) {
                    SetWindowPos(h, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
                    // Safety fallback: if desktop STILL covers h after HWND_TOP, desktop is raised -> elevate!
                    if (IsDesktopAbove(h)) {
                      ElevateAboveRaisedDesktop(h, desk, pinned);
                    }
                  }
                } else {
                  if (GetWindow(h, 3) != lowestApp) {
                    SetWindowPos(h, lowestApp, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
                    if (IsDesktopAbove(h)) {
                      SetWindowPos(h, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
                      if (IsDesktopAbove(h)) {
                        ElevateAboveRaisedDesktop(h, desk, pinned);
                      }
                    }
                  }
                }
              }
            }
          }
        }
        Thread.Sleep(50);
      }
    } finally {
      if (sentinel != IntPtr.Zero) DestroyWindow(sentinel);
    }
  }
}
