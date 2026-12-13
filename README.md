# 生活晴雨表 · 桌面挂件 (Shenghuo Widget)

集 **实时油价 / 金价 / 股市 / 自选基金 / 摸鱼日历 / 硬件监控 / 本机活动时间线 / Days Matter 独立玻璃日历事件挂件** 于一体的 Windows 桌面挂件与 Web 全栈应用。

## 目录结构

- `app/` — Electron Windows 桌面壳（主进程 `main.js`、硬件监控 `hardware.js`、活动时间线 `activity.js`、Win11 24H2/26H2 哨兵级桌面常驻守护 `desk-helper.cs`）
- `web/` — 顶部挂件 (`widget.html/css/js`)、独立 Days Matter 日历事件挂件 (`days.html/css/days_matter.js`)、主站完整版 (`index.html/styles.css/app.js/sync.js/guard.js`)
- `server/` — Python 3.11 后端服务 (`server.py`、`api_guard.py`、`cloud_sync.py`、`extensions.py`、`funds_news.py`)

## 核心特性

- **顶部吸附挂件**：实时油价、金价、股市指数、基金盈亏、摸鱼倒计时、CPU/GPU/内存/网速/屏幕帧数、一键收起 (`Alt+Shift+C`)、老板键 (`Alt+Shift+B`)、软件内一键下载校验与自动重启更新、支持 6 套主题 / 6 款字体 / 自定义背景图。
- **独立透明玻璃 Days Matter 日历与事件挂件 (`Alt+Shift+D`)**：
  - Win11 24H2/26H2 抗「显示桌面」防消失、磁吸贴边、右下角等比自由缩放
  - 中国大陆 2025–2028 法定假日与调休（`假`/`班`）、农历与 24 节气、实时天气
  - 48 款分类事件图标 + 关键词智能匹配、支持单次 / 每周 / 每月 / 每年公历 / 每年农历重复
  - 一键已完成 + 180 天日历回顾、到期自动置顶、准点/提前系统通知与提示音
  - 三端口令云同步（支持修改后自动静默同步）

## 本地构建

```powershell
cd app
npm install
npm run build
```
