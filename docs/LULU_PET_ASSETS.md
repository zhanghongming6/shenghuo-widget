# 噜噜桌宠素材来源与使用说明

## 一、版权与合规声明

- 参考项目：[richardzhuang0412/LuluConnect](https://github.com/richardzhuang0412/LuluConnect)（代码遵循 MIT 协议）。
- 角色与动画素材版权说明：[LuluConnect NOTICE.md](https://github.com/richardzhuang0412/LuluConnect/blob/main/NOTICE.md)。
- 「水豚噜噜」角色形象及相关动画二创素材版权归原作者/版权方所有，仅限**个人非商业**使用。
- 本项目面向个人非商业自用，已在 `app/pet/assets/` 内置精简版双角色核心 WebP 动作（共 16 个文件，约 2.84 MB）：
  - **噜噜（经典）**：9 组动作（待机、睡眠、安静、庆祝、互动、挥手、小动作×2、走动）。
  - **噜妹（蕾丝帽）**：7 组动作（待机、睡眠、安静、庆祝、互动、挥手/欢呼、小动作×2）。
  并完整保留原作者版权与出处声明文件 [`app/pet/assets/NOTICE.md`](../app/pet/assets/NOTICE.md) 及 [`app/pet/assets/LICENSE.LuluConnect.txt`](../app/pet/assets/LICENSE.LuluConnect.txt)。

---

## 二、四种素材加载优先级

1. **用户手动选择目录**：在「挂件设置 → 桌宠助手 → 素材管理」点击「选择目录」，支持覆盖使用本机完整版 `LuluPet`（路径仅存本机 `userData/pet-config.json`，不进云同步）。
2. **自动检测本机安装目录**：若本机已安装 `LuluPet`（如 `D:\LuluPet`、`%LOCALAPPDATA%\Programs\LuluPet` 等），自动优先加载。
3. **内置精简双角色素材（默认开箱即用）**：位于 `app/pet/assets/`，支持在设置页、托盘菜单与右键菜单随时一键切换「噜噜」与「噜妹」。
4. **内置几何占位降级（Placeholder）**：当内置与本地素材均不可用时自动降级，确保提醒、交互与测试永不中断。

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
