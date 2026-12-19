# 噜噜桌宠开发进度

## 基本信息

- 当前版本：v1.5.0 开发中
- 当前分支：feature/lulu-pet
- 当前阶段：Phase 1 启动
- 最近提交：待提交
- 最后更新时间：2026-12-19

## 已完成

- [x] 拉取 `origin/main` 最新代码（`f6ecd04`）并审阅 `AGENTS.md` 与 `docs/ui-guidelines.md`
- [x] 创建统一开发分支 `feature/lulu-pet`
- [x] 创建 `docs/LULU_PET_DEVELOPMENT_PLAN.md`、`docs/LULU_PET_ASSETS.md`、`docs/LULU_PET_PROGRESS.md`

## 正在开发

- [ ] Phase 1 · 桌宠基础引擎（`app/pet/*`）
- [ ] Phase 2 · 桌宠设置与基础交互（`web/pet-settings.js` + 托盘/快捷键）
- [ ] Phase 3 · 闹钟深度融合（3 种提醒方式 + 1s ACK 自动回退 + 批量切换恢复）
- [ ] Phase 4 · 日历事件深度融合（今日事项 + 到点提醒 + 完成顺延 + 隐藏窗提醒）
- [ ] Phase 5 · 生活晴雨表特色联动（下班/发薪/天气/久坐/节假日/番茄专注）
- [ ] Phase 6 · 自动化单测、性能验收、构建 v1.5.0、合并 main 与上线

## 已知问题

- 当前开发机未检测到 `D:\LuluPet`，已规划完整的自动检测 + 手动选目录 + 内置几何占位降级方案，并通过合成清单测试验证真实 `manifest.json` 兼容逻辑。

## 测试结果

- 待执行

## 下一步

1. 实现 `app/pet/pet-assets.js`、`app/pet/pet-manager.js`、`app/pet/pet-preload.js`、`app/pet/pet.html`、`app/pet/pet.css`、`app/pet/pet-renderer.js`。
2. 接入 `app/main.js`、`app/preload.js` 与 `web/pet-settings.js`。
3. 深度融合 `web/alarm_engine.js`、`web/alarms.js`、`web/days_matter.js`、`web/widget.js`。
4. 执行单测、Electron E2E 与性能验收，打包发布 v1.5.0。

## 重要注意事项

- 不修改已有业务数据结构，不破坏云同步。
- 不提交第三方角色素材。
- 不提交服务器密钥或个人配置。
- 保留原有闹钟弹窗与系统通知提醒方式。
