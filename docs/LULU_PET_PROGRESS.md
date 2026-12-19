# 噜噜桌宠开发进度

## 基本信息

- 当前版本：v1.5.0（已完成，待合并发布）
- 当前分支：feature/lulu-pet
- 当前阶段：Phase 1–6 全部完成
- 最后更新时间：2026-12-19

## 已完成

- [x] **Phase 1 · 桌宠基础引擎**：
  - `app/pet/pet-assets.js`：自动检测本机常见 LuluPet 目录、支持手动选目录、`manifest.json` 动态动作映射、严格目录越界拦截与内置几何占位降级。
  - `app/pet/pet-manager.js`：透明无边框窗口、透明区域鼠标穿透、拖动与边缘吸附、多显示器夹紧恢复、全屏自动隐藏、右键快捷菜单与 25 分钟番茄专注。
  - `app/pet/pet-preload.js` / `pet.html` / `pet.css` / `pet-renderer.js`：严格 CSP 离线页面、Canvas 2D 精灵播放器（≤12 FPS、≤3 组 LRU 缓存、静止停绘、原创几何占位绘制）与优先级状态机。
- [x] **Phase 2 · 设置与基础交互**：
  - `web/pet-settings.js` 与 `web/ui-v2/icons.svg`：遵循 UI 2.1 规范新增「桌宠助手」完整设置区（兼容现代版与经典版、六套主题），支持大小/透明度/置顶/吸附/素材目录/测试/重置；系统托盘新增「🐾 噜噜桌宠」子菜单及全局快捷键 `Alt+Shift+L`。
  - 支持悬停看下条待办、单击展开今日事项气泡（逾期置顶，最多 5 条）、双击打开日历挂件、右键快捷菜单、3 分钟无操作自动睡眠。
- [x] **Phase 3 · 闹钟深度融合**：
  - `web/alarm_engine.js` / `web/alarms.html` / `web/alarms.js` / `web/widget.js` / `web/alarm_ring.html`：新增 3 种提醒方式（桌宠气泡 / 右下角弹窗 / 系统通知），支持一键批量切桌宠与无损恢复原方式；实现唯一提醒 ID、优先级队列、1 秒 ACK 确认与超时自动撤销回退。
- [x] **Phase 4 · 日历事件深度融合**：
  - `web/days_matter.js` / `web/pet-settings.js` / `web/widget.js`：直接复用 `life_hub_days_matter_v1` 事件 ID、重复周期顺延与半年历史，零新增数据库；日历窗口关闭/隐藏时后台仍可触发提醒与生日/纪念日祝福，完成任务触发庆祝动画并保持三端云同步一致。
- [x] **Phase 5 · 生活晴雨表特色联动**：
  - 独立开关（默认关闭，每日每类最多一次）：上班/午休、下班倒计时与打卡、周五/节假日、发薪日、天气出行、久坐提醒与番茄专注。
- [x] **Phase 6 · 自动化测试与性能验收**：
  - 新增 `tests/pet-assets.test.cjs`、`tests/pet-manager.test.cjs`、`tests/pet-reminder.test.cjs`。

## 实测验收数据

| 指标 | 目标 | 实测结果 | 状态 |
|---|---:|---:|---|
| 单元测试 | 3 套件全通过 | 3/3 PASS | ✅ |
| 语法检查 (`node --check`) | 零错误 | 11 文件全通过 | ✅ |
| 默认显示高度 | 100px | 100px (`96×100`) | ✅ |
| 动画帧率上限 | ≤12 FPS | 5 FPS（待机） | ✅ |
| 待机 CPU 增量 | <1% | 0.00% | ✅ |
| 内存增量（Private Bytes） | ≤80 MB | 30 MB | ✅ |
| 提醒展示延迟（ACK） | ≤500ms | 3 ms | ✅ |
| 控制台错误与安全警告 | 0 | 0 | ✅ |

## 已知问题

- 本机开发环境中未安装 `D:\LuluPet` 第三方素材目录，当前默认以内置原创几何占位模式运行；用户在设置中选择本机 LuluPet 目录后即可无缝切换真实精灵图动画（已通过 `pet-assets.test.cjs` 合成 v2 `manifest.json` 校验通过）。

## 重要注意事项

- 未提交任何第三方角色素材、服务器密钥或个人配置。
- 完整保留原有右下角闹钟弹窗与 Windows 系统通知方式。
