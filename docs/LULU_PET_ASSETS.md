# 噜噜桌宠素材来源与使用说明

## 一、版权与合规声明

- 参考项目：[richardzhuang0412/LuluConnect](https://github.com/richardzhuang0412/LuluConnect)（代码遵循 MIT 协议）。
- 角色与动画素材版权说明：[LuluConnect NOTICE.md](https://github.com/richardzhuang0412/LuluConnect/blob/main/NOTICE.md)。
- 「水豚噜噜」角色形象及相关动画二创素材版权归原作者/版权方所有，仅限**个人非商业**使用。
- 本仓库（`shenghuo-widget`）**不包含、不提交、不自动下载**任何第三方角色或精灵图素材，也不会将角色素材上传至生产服务器或打包进公开安装包。

---

## 二、三种素材加载策略

1. **自动检测本机安装目录**：启动时依次探测本机常见安装路径（例如 `D:\LuluPet`、`C:\LuluPet`、`E:\LuluPet`、`%LOCALAPPDATA%\Programs\LuluPet`、`%LOCALAPPDATA%\LuluPet`、`%ProgramFiles%\LuluPet` 等）。
2. **用户手动选择目录**：在「挂件设置 → 桌宠助手 → 素材管理」点击「选择目录」，支持直接选择 `LuluPet` 根目录、`resources`、`resources\web` 或 `resources\web\assets`。路径仅保存在本机 Electron `userData/pet-config.json`，不写死盘符、不参与云同步。
3. **内置几何占位模式（Placeholder）**：在新电脑或未安装本地素材时自动降级为程序绘制的轻量几何占位桌宠（Canvas 2D 原创矢量绘制），所有动画状态（待机、睡眠、挥手、庆祝、互动、走动）、提醒气泡、闹钟与日历联动均可正常开发、测试与使用。

---

## 三、已兼容的 `manifest.json` 结构

典型本机素材目录结构：

```text
<LuluPet>/
└── resources/
    └── web/
        └── assets/
            ├── manifest.json
            └── sprites/
                └── *.webp
```

`app/pet/pet-assets.js` 通过 `manifest.json` 动态解析动作（禁止写死带哈希的图片文件名）：

- 读取 `characters.lulu.outfits.classic.actions`（兼容首个可用角色/装扮及顶层 `actions` 简化清单）。
- 按语义自动映射 8 类动作：
  - `idle`（待机，循环）
  - `sleep`（睡眠，循环）
  - `quiet`（安静静止）
  - `happy`（庆祝，优先 `actions.happy` 或 `named` 中 `celebrate/clap`）
  - `react`（点击互动）
  - `wave`（挥手提醒，优先 `actions.wave` 或 `named` 中 `wave` 片段，回退 `react/happy`）
  - `fidget`（随机小动作，取自 `fidgets[]`）
  - `run`（移动，优先 `actions.run` 或 `named` 中 `run/walk`，回退 `idle`）
- 精灵图读取采用主进程固定白名单接口 `pet:load-clip(clipId)`，严格校验解析后的文件路径位于素材根目录内，杜绝目录穿越与任意本地文件读取。
