# Changelog

本项目的所有显著变更记录于此。格式基于 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [0.6.0] - 2026-12-17

### Fixed

- **自动续登重构**：修复 `@connect` 缺失 SSO 跳转域、旧 metric 接口在 `GM_xmlhttpRequest` 无 `Referer` 请求下返回 `402 NotEnoughResource` 以及掉线返回 302 登录页被漏检/误判成功、12h 提前请求 `/login` 短路空转，以及 `GM_xmlhttpRequest` 无法执行 `account.aliyun.com` JS 回调换票等问题；devops 同域探活优先走原生 `fetch(redirect: "manual")`
- **暗黑模式 EasyMDE 白底修复**：二次还原规则排除浅色皮肤 `.CodeMirror.cm-s-easymde` / `.cm-s-default` 及预览区代码块，解决 Projex Markdown 描述/预览区在暗色模式下变纯白底黑字的问题
- 油猴菜单中主题项的 `✓` 勾选标记现在会在切换后动态刷新

### Added

- 隐藏 `iframe` 真·静默换票（`next_url` 指向轻量 JSON 接口，零 SPA 加载开销）、`visibilitychange` 唤醒即检、原生过期弹窗观测与跨标签页自动自愈（`GM_addValueChangeListener`）
- 触及阿里云主账号 72h / RAM 24h 硬上限时的顶栏轻量过期胶囊与**重登自动跳回原页面**兜底
- 复刻云效官方 Teamix / Fusion Next 组件库视觉体系（直接复用官方 CSS Variables）：导航栏线性 SVG 图标、`.next-overlay-inner` 设置 Popover、Fusion Switch 拨动开关、主题分段器、Message 全局轻提示与 Inline Notice 草稿横幅
- EasyMDE Markdown 预览排版美化（无衬线字体、清晰标题层级、代码块/引用/表格样式与防溢出）
- Projex Cangjie 富文本编辑器 **Markdown 智能粘贴转富文本**（`Cmd/Ctrl+Shift+V` 保留纯文本）与工具栏 **「MD→富文本」** 一键兜底转换按钮
- Projex 需求/缺陷详情页一键复制干净 Markdown 引用与 Git 分支名（自动区分 `feat/`、`fix/`、`chore/`）
- Projex 描述与评论区防丢草稿箱（`localStorage` 防抖暂存、重开一键恢复、提交/取消自动清理）

## [0.5.1] - 2026-11-02

### Added

- `@icon`（云效官方 CDN 图标）与中文 `@description`、`@homepageURL` / `@supportURL`
- 仓库公开发布准备

## [0.5.0] - 2026-11-02

### Changed

- 主题切换按钮复用云效导航原生 `.tb-navigation-entrance` 结构（32x32，与帮助/铃铛同款观感，自带 hover 反馈）
- 悬浮提示改为 CSS 仿制站点深色气泡（含箭头），颜色按主题反转补偿

## [0.4.0] - 2026-11-02

### Added

- 导航栏头像左侧主题切换按钮：◐ 跟随系统 → ☾ 暗色 → ☀ 亮色，与油猴菜单共享持久化状态

## [0.3.0] - 2026-11-02

### Changed

- 暗色观感优化：`contrast(0.92)` 抬黑位恢复表面分层（修复死黑压平），`saturate(0.85)` 抑制霓虹感
- 弹窗阴影 `.next-dialog` 与弹层遮罩 `.next-overlay-backdrop` 反转补偿，消除白色光晕与白纱
- `titleDate` / `title-date` 连字符变体选择器补齐

## [0.2.0] - 2026-11-02

### Added

- 代码管理（codeup.aliyun.com）与流水线（flow.aliyun.com）域支持（`@match` 扩展）
- 暗色模式：WCAG 逐元素对比度审计与次级文字提亮；原生深色代码编辑器二次还原
- 续登改用 `GM_xmlhttpRequest` 跨域统一心跳；`GM_setValue` 时间戳节流（多标签页防重复）；「续登状态」弹窗

## [0.1.0] - 2026-11-02

### Added

- 首版：invert 暗黑模式（跟随系统 / 可锁定）、TB 心跳保活、401 掉线自动恢复
