"use strict";
/**
 * 生活晴雨表挂件 v1.1.1 · 稳定安全版硬件采集
 * - 彻底移除高危内核 WMI 轮询（GPUEngine / GPUAdapterMemory / MSAcpi_ThermalZoneTemperature），
 *   避免在 AMD 锐龙核显 / 笔记本驱动上触发 KERNEL_MODE_HEAP_CORRUPTION (0x13A) 蓝屏。
 * - CPU 占用：纯 Node os.cpus() 差分
 * - 内存：纯 Node os.totalmem / os.freemem
 * - NVIDIA 显卡：仅检测到 nvidia-smi 时才查询（温度 / 占用 / 显存 / 功耗 / 风扇 / 频率）
 * - 核显/A卡：仅启动时从只读注册表读取显卡型号与显存容量（零驱动探测）
 * - 网速 / 电池 / Top3 进程 / 全屏检测：全部采用纯用户态 .NET / Win32 API
 * - CPU 温度：仅检测到 LibreHardwareMonitor / OpenHardwareMonitor 进程正在运行时才读取
 */
const os = require("os");
const { execFile, spawn } = require("child_process");

let si = null;
function getSi() {
  if (si === null) {
    try { si = require("systeminformation"); } catch { si = false; }
  }
  return si || null;
}

const PS_SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Windows.Forms -ErrorAction SilentlyContinue
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class WinFsProbe {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hWnd, uint flags);
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr hMon, ref MONITORINFO mi);
  public static uint GetIdleSeconds() {
    LASTINPUTINFO lii = new LASTINPUTINFO();
    lii.cbSize = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO));
    if (!GetLastInputInfo(ref lii)) return 0;
    uint tick = (uint)Environment.TickCount;
    uint diff = tick - lii.dwTime;
    return diff / 1000;
  }
  public static string GetForegroundTitle(out uint pid) {
    pid = 0;
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return "";
    GetWindowThreadProcessId(h, out pid);
    StringBuilder sb = new StringBuilder(256);
    GetWindowText(h, sb, 256);
    return sb.ToString();
  }
  public static bool IsFullscreen() {
    IntPtr h = GetForegroundWindow();
    if (h == IntPtr.Zero) return false;
    StringBuilder cls = new StringBuilder(64);
    GetClassName(h, cls, 64);
    string cn = cls.ToString();
    if (cn == "Progman" || cn == "WorkerW" || cn == "Shell_TrayWnd" || cn == "Shell_SecondaryTrayWnd") return false;
    RECT r;
    if (!GetWindowRect(h, out r)) return false;
    IntPtr mon = MonitorFromWindow(h, 2);
    if (mon == IntPtr.Zero) return false;
    MONITORINFO mi = new MONITORINFO();
    mi.cbSize = Marshal.SizeOf(typeof(MONITORINFO));
    if (!GetMonitorInfo(mon, ref mi)) return false;
    int mw = mi.rcMonitor.R - mi.rcMonitor.L;
    int mh = mi.rcMonitor.B - mi.rcMonitor.T;
    return (r.R - r.L) >= mw - 2 && (r.B - r.T) >= mh - 2 && r.L <= mi.rcMonitor.L + 2 && r.T <= mi.rcMonitor.T + 2;
  }
  [StructLayout(LayoutKind.Sequential)] public struct UNSIGNED_RATIO { public uint uiNumerator; public uint uiDenominator; }
  [StructLayout(LayoutKind.Sequential, Pack=1)]
  public struct DWM_TIMING_INFO {
    public uint cbSize;
    public UNSIGNED_RATIO rateRefresh;
    public ulong qpcRefreshPeriod;
    public UNSIGNED_RATIO rateCompose;
    public ulong qpcVBlank;
    public ulong cRefresh;
    public uint cDXRefresh;
    public ulong qpcCompose;
    public ulong cFrame;
    public uint cDXPresent;
    public ulong cRefreshFrame;
    public ulong cFrameSubmitted;
    public uint cDXPresentSubmitted;
    public ulong cFrameConfirmed;
    public uint cDXPresentConfirmed;
    public ulong cRefreshConfirmed;
    public uint cDXRefreshConfirmed;
    public ulong cFramesLate;
    public ulong cFramesOutstanding;
    public ulong cFrameDisplayed;
    public ulong qpcFrameDisplayed;
    public ulong cRefreshFrameDisplayed;
    public ulong cFrameComplete;
    public ulong qpcFrameComplete;
    public ulong cFramePending;
    public ulong qpcFramePending;
    public ulong cFramesDisplayed;
    public ulong cFramesComplete;
    public ulong cFramesPending;
    public ulong cFramesAvailable;
    public ulong cFramesDropped;
    public ulong cFramesMissed;
    public ulong cRefreshNextDisplayed;
    public ulong cRefreshNextPresented;
    public ulong cRefreshesDisplayed;
    public ulong cRefreshesPresented;
    public ulong cRefreshStarted;
    public ulong cPixelsReceived;
    public ulong cPixelsDrawn;
    public ulong cBuffersEmpty;
  }
  [DllImport("dwmapi.dll")] public static extern int DwmGetCompositionTimingInfo(IntPtr hwnd, ref DWM_TIMING_INFO pTimingInfo);
  public static double GetDwmRefreshHz(out ulong dropped) {
    dropped = 0;
    DWM_TIMING_INFO t = new DWM_TIMING_INFO();
    t.cbSize = (uint)Marshal.SizeOf(typeof(DWM_TIMING_INFO));
    if (DwmGetCompositionTimingInfo(IntPtr.Zero, ref t) != 0) return 0;
    dropped = t.cFramesDropped;
    if (t.rateRefresh.uiDenominator == 0) return 0;
    return (double)t.rateRefresh.uiNumerator / t.rateRefresh.uiDenominator;
  }
}
"@ -ErrorAction SilentlyContinue | Out-Null

# One-time safe registry read for GPU name/VRAM (touches zero graphics kernel drivers)
$gpuStatic = $null
try {
  $keys = Get-ChildItem 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -match '^\d{4}$' }
  $bestName = ''; $bestVram = [int64]0
  foreach ($k in $keys) {
    $p = Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue
    $desc = $p.DriverDesc
    if (-not $desc) { continue }
    $vram = [int64]0
    if ($p.'HardwareInformation.qwMemorySize') { $vram = [int64]$p.'HardwareInformation.qwMemorySize' }
    elseif ($p.'HardwareInformation.MemorySize' -is [int] -or $p.'HardwareInformation.MemorySize' -is [int64]) { $vram = [int64]$p.'HardwareInformation.MemorySize' }
    if ($vram -ge $bestVram -or -not $bestName) { $bestVram = $vram; $bestName = [string]$desc }
  }
  if ($bestName) { $gpuStatic = @{ name = $bestName; vram = $bestVram } }
} catch {}

$loop = 0
$prevProcCpu = @{}
$prevProcTs = [DateTime]::UtcNow
$cores = [Environment]::ProcessorCount

while ($true) {
  $o = @{}
  if ($loop -eq 0 -and $gpuStatic) { $o.gpuStatic = $gpuStatic }
  try { $o.fullscreen = [WinFsProbe]::IsFullscreen() } catch { $o.fullscreen = $false }
  try {
    [uint32]$fgPid = 0
    $fgTitle = [WinFsProbe]::GetForegroundTitle([ref]$fgPid)
    $fgProc = ''
    if ($fgPid -gt 0) {
      $pObj = Get-Process -Id $fgPid -ErrorAction SilentlyContinue
      if ($pObj) { $fgProc = [string]$pObj.ProcessName }
    }
    $idleSec = [WinFsProbe]::GetIdleSeconds()
    $o.fg = @{ proc = $fgProc; title = [string]$fgTitle; idleSec = [int]$idleSec }
  } catch {}
  try {
    [uint64]$dropped = 0
    $hz = [WinFsProbe]::GetDwmRefreshHz([ref]$dropped)
    if ($hz -gt 10 -and $hz -lt 1000) { $o.dwm = @{ hz = [math]::Round($hz, 1); dropped = [int64]$dropped } }
  } catch {}
  try {
    $rx = [int64]0; $tx = [int64]0
    foreach ($n in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
      if ($n.OperationalStatus -ne 'Up') { continue }
      if ($n.NetworkInterfaceType -eq 'Loopback' -or $n.NetworkInterfaceType -eq 'Tunnel') { continue }
      $st = $n.GetIPStatistics(); $rx += $st.BytesReceived; $tx += $st.BytesSent
    }
    $o.rx = $rx; $o.tx = $tx
  } catch {}

  # Pure Win32 user-mode battery status (zero WMI)
  if ($loop % 6 -eq 0) {
    try {
      $ps = [System.Windows.Forms.SystemInformation]::PowerStatus
      if ($ps -and $ps.BatteryChargeStatus -ne [System.Windows.Forms.BatteryChargeStatus]::NoSystemBattery -and $ps.BatteryLifePercent -le 1.0) {
        $o.battery = @{ pct = [int][math]::Round($ps.BatteryLifePercent * 100); ac = ($ps.PowerLineStatus -eq [System.Windows.Forms.PowerLineStatus]::Online) }
      } else { $o.battery = $null }
    } catch {}
  }

  # Top 3 CPU & Memory processes (pure Win32 Get-Process, zero WMI)
  if ($loop % 2 -eq 0) {
    try {
      $nowTs = [DateTime]::UtcNow
      $dtSec = [math]::Max(0.5, ($nowTs - $prevProcTs).TotalSeconds)
      $procs = Get-Process | Where-Object { $_.Id -ne 0 }
      $curCpu = @{}
      $cpuDiffs = @()
      $memByName = @{}
      $hasLhm = $false; $hasOhm = $false
      foreach ($p in $procs) {
        $nm = $p.ProcessName
        if (-not $nm -or $nm -eq 'Idle') { continue }
        if ($nm -eq 'LibreHardwareMonitor') { $hasLhm = $true }
        elseif ($nm -eq 'OpenHardwareMonitor') { $hasOhm = $true }
        $wsMb = [math]::Round($p.WorkingSet64 / 1MB)
        if ($memByName.ContainsKey($nm)) { $memByName[$nm] += $wsMb } else { $memByName[$nm] = $wsMb }
        $cpuS = $p.CPU
        if ($null -ne $cpuS) {
          $curCpu[$p.Id] = $cpuS
          if ($prevProcCpu.ContainsKey($p.Id)) {
            $d = $cpuS - $prevProcCpu[$p.Id]
            if ($d -gt 0.01) {
              $pct = [math]::Round(($d / ($dtSec * $cores)) * 100, 1)
              $cpuDiffs += @{ name = $nm; pct = $pct }
            }
          }
        }
      }
      $prevProcCpu = $curCpu
      $prevProcTs = $nowTs
      $cpuAgg = @{}
      foreach ($c in $cpuDiffs) {
        if ($cpuAgg.ContainsKey($c.name)) { $cpuAgg[$c.name] += $c.pct } else { $cpuAgg[$c.name] = $c.pct }
      }
      $o.topCpu = @($cpuAgg.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 3 | ForEach-Object { @{ name = $_.Key; pct = [math]::Min(100, [math]::Round($_.Value, 1)) } })
      $o.topMem = @($memByName.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 3 | ForEach-Object { @{ name = $_.Key; mb = [int]$_.Value } })

      # Only read LHM/OHM temperature WMI if the user actually has that app running
      $ns = if ($hasLhm) { 'root/LibreHardwareMonitor' } elseif ($hasOhm) { 'root/OpenHardwareMonitor' } else { $null }
      if ($ns) {
        try {
          $s = Get-CimInstance -Namespace $ns -ClassName Sensor -ErrorAction Stop | Where-Object { $_.SensorType -eq 'Temperature' }
          if ($s) {
            $cpu = $s | Where-Object { $_.Identifier -match 'cpu' -and $_.Name -match 'Package|Tctl|Tdie|Average' } | Select-Object -First 1
            if (-not $cpu) { $cpu = $s | Where-Object { $_.Identifier -match 'cpu' } | Sort-Object Value -Descending | Select-Object -First 1 }
            $gpu = $s | Where-Object { $_.Identifier -match 'gpu' -and $_.Name -match 'Core|GPU' } | Select-Object -First 1
            $temps = @{ src = $ns.Split('/')[1] }
            if ($cpu) { $temps.cpu = [double]$cpu.Value }
            if ($gpu) { $temps.gpu = [double]$gpu.Value }
            $o.temps = $temps
          }
        } catch {}
      }
    } catch {}
  }

  $loop++
  if ($loop % 20 -eq 0) {
    try { if (-not (Get-Process -Id $parentPid -ErrorAction SilentlyContinue)) { break } } catch { break }
    [System.GC]::Collect()
  }
  Write-Output ($o | ConvertTo-Json -Compress -Depth 5)
  Start-Sleep -Milliseconds 2500
}
`;

function encodePs(script) {
  return Buffer.from(script, "utf16le").toString("base64");
}

class HardwareMonitor {
  constructor(onFullscreenChange, onForegroundSample) {
    this.timers = [];
    this.prevCpu = null;
    this.prevNet = null;
    this.ps = null;
    this.psRestarts = 0;
    this.stopped = false;
    this.hasNvidia = null;
    this.isFullscreen = false;
    this.onFullscreenChange = typeof onFullscreenChange === "function" ? onFullscreenChange : null;
    this.onForegroundSample = typeof onForegroundSample === "function" ? onForegroundSample : null;
    const cpus = os.cpus() || [];
    this.data = {
      ts: Date.now(),
      host: os.hostname(),
      os: `${os.type()} ${os.release()}`,
      uptime: os.uptime(),
      cpu: {
        model: (cpus[0]?.model || "CPU").replace(/\s+/g, " ").trim(),
        cores: cpus.length,
        baseMhz: cpus[0]?.speed || 0,
        curGhz: null,
        load: null,
        perCore: [],
        temp: null,
        tempSrc: "",
      },
      mem: { total: os.totalmem(), used: 0, pct: 0 },
      gpu: { available: false, vendor: "", name: "", util: null, temp: null, memUsed: null, memTotal: null, power: null, fan: null, clock: null },
      net: { rx: 0, tx: 0, rxRate: 0, txRate: 0 },
      topCpu: [],
      topMem: [],
      disk: [],
      battery: null,
      display: { hz: null, width: null, height: null, dwmDropped: 0 },
    };
  }

  setDisplayInfo(info) {
    if (!info || typeof info !== "object") return;
    if (typeof info.hz === "number" && info.hz > 10 && info.hz < 1000) {
      this.data.display.hz = Math.round(info.hz * 10) / 10;
    }
    if (typeof info.width === "number" && info.width > 0) this.data.display.width = info.width;
    if (typeof info.height === "number" && info.height > 0) this.data.display.height = info.height;
  }

  start() {
    this.tickCpu();
    this.tickMem();
    this.timers.push(setInterval(() => { this.tickCpu(); this.tickMem(); }, 1000));
    // Stagger heavier probes so top-bar & desktop widget render instantly on boot/autostart
    this.timers.push(setTimeout(() => {
      if (!this.stopped && process.platform === "win32") this.startPs();
    }, 2200));
    this.timers.push(setTimeout(() => {
      if (this.stopped) return;
      this.detectNvidia().then((ok) => {
        if (ok && !this.stopped) {
          this.tickNvidia();
          this.timers.push(setInterval(() => this.tickNvidia(), 2500));
        }
      });
    }, 3500));
    this.timers.push(setTimeout(() => {
      if (this.stopped) return;
      this.tickDisk();
      this.timers.push(setInterval(() => this.tickDisk(), 90000));
    }, 7000));
  }

  stop() {
    this.stopped = true;
    this.timers.forEach((t) => { clearInterval(t); clearTimeout(t); });
    this.timers = [];
    if (this.ps) { try { this.ps.kill(); } catch {} this.ps = null; }
  }

  snapshot() {
    this.data.ts = Date.now();
    this.data.uptime = os.uptime();
    return JSON.parse(JSON.stringify(this.data));
  }

  tickCpu() {
    const cpus = os.cpus();
    if (!cpus || !cpus.length) return;
    const cur = cpus.map((c) => {
      const t = c.times;
      const total = t.user + t.nice + t.sys + t.idle + t.irq;
      return { idle: t.idle, total };
    });
    if (this.prevCpu && this.prevCpu.length === cur.length) {
      let idleSum = 0;
      let totalSum = 0;
      const per = cur.map((c, i) => {
        const di = c.idle - this.prevCpu[i].idle;
        const dt = c.total - this.prevCpu[i].total;
        idleSum += di;
        totalSum += dt;
        return dt > 0 ? Math.round((1 - di / dt) * 100) : 0;
      });
      this.data.cpu.load = totalSum > 0 ? Math.round((1 - idleSum / totalSum) * 1000) / 10 : 0;
      this.data.cpu.perCore = per;
    }
    this.prevCpu = cur;
  }

  tickMem() {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    this.data.mem = { total, used, pct: Math.round((used / total) * 1000) / 10 };
  }

  detectNvidia() {
    return new Promise((resolve) => {
      execFile("nvidia-smi", ["-L"], { windowsHide: true, timeout: 3000 }, (err, stdout) => {
        this.hasNvidia = !err && /GPU/i.test(stdout || "");
        resolve(this.hasNvidia);
      });
    });
  }

  tickNvidia() {
    const fields = "name,temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw,fan.speed,clocks.gr";
    execFile("nvidia-smi", [`--query-gpu=${fields}`, "--format=csv,noheader,nounits"], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
      if (err || !stdout) return;
      const line = stdout.split(/\r?\n/).find((l) => l.trim());
      if (!line) return;
      const p = line.split(",").map((s) => s.trim());
      const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
      Object.assign(this.data.gpu, {
        available: true,
        vendor: "NVIDIA",
        name: p[0] || this.data.gpu.name,
        temp: num(p[1]),
        util: num(p[2]),
        memUsed: num(p[3]) !== null ? num(p[3]) * 1048576 : null,
        memTotal: num(p[4]) !== null ? num(p[4]) * 1048576 : null,
        power: num(p[5]),
        fan: num(p[6]),
        clock: num(p[7]),
      });
    });
  }

  async tickDisk() {
    const s = getSi();
    if (!s) return;
    try {
      const fs = await s.fsSize();
      this.data.disk = (fs || [])
        .filter((d) => d.size > 1e9)
        .slice(0, 6)
        .map((d) => ({ mount: d.mount || d.fs, size: d.size, used: d.used, pct: Math.round((d.use || 0) * 10) / 10 }));
    } catch {}
  }

  startPs() {
    if (this.stopped) return;
    try {
      const psBody = `$parentPid = ${process.pid}\r\n` + PS_SCRIPT;
      const ps = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encodePs(psBody)], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "ignore"],
      });
      this.ps = ps;
      let buf = "";
      ps.stdout.setEncoding("utf8");
      ps.stdout.on("data", (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (line.startsWith("{")) {
            try { this.applyPs(JSON.parse(line)); } catch {}
          }
        }
      });
      ps.on("exit", () => {
        this.ps = null;
        if (this.stopped) return;
        this.psRestarts++;
        setTimeout(() => this.startPs(), Math.min(60000, 4000 * this.psRestarts));
      });
    } catch {}
  }

  applyPs(o) {
    const now = Date.now();
    if (o.gpuStatic && !this.hasNvidia) {
      this.data.gpu.available = true;
      this.data.gpu.name = o.gpuStatic.name || this.data.gpu.name;
      if (/AMD|Radeon/i.test(this.data.gpu.name)) this.data.gpu.vendor = "AMD";
      else if (/Intel/i.test(this.data.gpu.name)) this.data.gpu.vendor = "Intel";
      else if (/NVIDIA/i.test(this.data.gpu.name)) this.data.gpu.vendor = "NVIDIA";
      if (o.gpuStatic.vram > 0) this.data.gpu.memTotal = o.gpuStatic.vram;
    }
    if (typeof o.fullscreen === "boolean" && o.fullscreen !== this.isFullscreen) {
      this.isFullscreen = o.fullscreen;
      if (this.onFullscreenChange) {
        try { this.onFullscreenChange(this.isFullscreen); } catch {}
      }
    }
    if (typeof o.rx === "number" && typeof o.tx === "number") {
      if (this.prevNet) {
        const dt = Math.max(0.5, (now - this.prevNet.t) / 1000);
        this.data.net.rxRate = Math.max(0, (o.rx - this.prevNet.rx) / dt);
        this.data.net.txRate = Math.max(0, (o.tx - this.prevNet.tx) / dt);
      }
      this.prevNet = { rx: o.rx, tx: o.tx, t: now };
      this.data.net.rx = o.rx;
      this.data.net.tx = o.tx;
    }
    if (o.temps) {
      if (typeof o.temps.cpu === "number" && o.temps.cpu > 0 && o.temps.cpu < 130) {
        this.data.cpu.temp = Math.round(o.temps.cpu * 10) / 10;
        this.data.cpu.tempSrc = o.temps.src || "";
      }
      if (!this.hasNvidia && typeof o.temps.gpu === "number" && o.temps.gpu > 0) {
        this.data.gpu.temp = Math.round(o.temps.gpu);
        this.data.gpu.available = true;
      }
    }
    if (Array.isArray(o.topCpu)) this.data.topCpu = o.topCpu;
    if (Array.isArray(o.topMem)) this.data.topMem = o.topMem;
    if ("battery" in o) this.data.battery = o.battery || null;
    if (o.dwm && typeof o.dwm.hz === "number" && o.dwm.hz > 10 && o.dwm.hz < 1000) {
      this.data.display.hz = Math.round(o.dwm.hz * 10) / 10;
      if (typeof o.dwm.dropped === "number") this.data.display.dwmDropped = o.dwm.dropped;
    }
    if (o.fg && this.onForegroundSample) {
      try { this.onForegroundSample(o.fg); } catch {}
    }
  }
}

module.exports = { HardwareMonitor };
