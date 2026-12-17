# 云效增强：暗黑模式 + 自动续登 + Projex 效率工具

[![License: MIT](https://img.shields.io/github/license/TAHD3R/yunxiao-userscript)](LICENSE)
[![GreasyFork](https://img.shields.io/greasyfork/v/603401)](https://greasyfork.org/zh-CN/scripts/603401)
[![GreasyFork installs](https://img.shields.io/greasyfork/dt/603401)](https://greasyfork.org/zh-CN/scripts/603401)

为阿里云·云效（Yunxiao）提供**暗黑模式（含 Markdown 预览修复与排版美化）**、**登录会话真·静默续登与重登回原位**，以及 **Projex 协作效率增强**的用户脚本，覆盖项目协作（Projex / devops）、代码管理（Codeup）、流水线（Flow）三个站点。

## 安装

- **GreasyFork（推荐）**：[https://greasyfork.org/zh-CN/scripts/603401](https://greasyfork.org/zh-CN/scripts/603401)
- **GitHub 直装**：Tampermonkey 中打开 [main 分支源码](https://github.com/TAHD3R/yunxiao-userscript/raw/main/yunxiao-enhance.user.js) 即触发安装；后续更新需手动或改用 GreasyFork 渠道

## 功能

### 暗黑模式 & Markdown 排版美化

- 全站 invert 反转打底，图片 / 头像 / 视频自动还原，原生深色代码编辑器二次还原
- 显式排除 Projex 浅色皮肤 EasyMDE（`.CodeMirror.cm-s-easymde`），修复暗黑模式下 Markdown 描述与预览区变纯白底黑字的问题
- 美化 EasyMDE Markdown 预览排版（覆盖等宽字体，统一标题层级、行高、列表、引用块、代码块与表格观感，避免长行溢出）
- 弹窗阴影与弹层遮罩做了反转补偿，无白色光晕 / 白纱
- 导航栏头像左侧按钮：左键循环切换 **◐ 跟随系统 → ☾ 暗色 → ☀ 亮色**，**右键（或 Alt/Shift+左键）打开原生风格设置与续登面板**；选择跨标签页实时同步

### 自动续登 & 重登回原位

- **严格探活**：选用无 `Referer` 同样稳定返回 200 且未登录时绝不清空主登录票据的接口，devops 同域优先使用原生 `fetch(redirect: "manual")`，跨域走带 `Referer` 的 `GM_xmlhttpRequest`，彻底杜绝旧接口的 `402` 异常及 302 登录页误判
- **唤醒即检 + 弹窗观测**：20 分钟跨页节流巡检 + `visibilitychange` 休眠/切回标签立刻检活 + 监听云效原生过期弹窗
- **隐藏 iframe 真·静默换票**：阿里云 `account.aliyun.com/login/login.htm` 通过页面 JS 回调 `account-devops` 换发 `AONE_SESSION`，普通 HTTP 请求无法执行 JS；当子会话失效且阿里云主 SSO（主账号最长 72h / RAM 最长 24h）仍有效时，通过 1×1 隐藏 iframe 指向轻量接口完成无感换票并自动回收
- **跨标签页自愈**：通过 `GM_addValueChangeListener` 同步恢复信号，任一标签页重登后其余旧标签自动恢复正常状态
- **硬上限到期闭环**：触及阿里云主账号 72h / RAM 24h 硬上限时，顶栏显示轻量红色胶囊「会话已过期 · 去登录」，点击重登后自动跳回原来的需求/缺陷/迭代页面（不再被甩回工作台）

### Projex 协作效率增强（均可按需开关）

- **富文本 Markdown 智能粘贴**：在 Projex 默认 Cangjie 富文本编辑器中直接粘贴纯文本 Markdown（无论是人工粘贴还是 Agent 辅助填单），自动转为标准语义 HTML 渲染为原生标题/列表/加粗/代码块/表格，彻底告别字面量 `## `（按 `Cmd/Ctrl+Shift+V` 可保留纯文本原样粘贴）
- **工具栏「MD→富文本」兜底按钮**：在 Cangjie 工具栏「Markdown」切换按钮左侧注入一键转换按钮，已通过逐字输入或自动化填充进去的 `## ` 纯文本可一键转为原生富文本
- **一键复制引用与 Git 分支名**：在需求/缺陷编号旁注入极简 `MD`（复制 `[编号 标题](干净链接)`）与 `分支`（自动匹配 `feat/`、`fix/`、`chore/` 前缀）按钮
- **描述与评论防丢草稿箱**：按事项 ID 与编辑区防抖暂存未提交草稿到 `localStorage`（7 天自动清理），遇到会话过期或误关页面重开后自动提示一键恢复；提交或取消后自动清理

## 工作原理与平台限制

| 凭据 / 机制 | 生命周期 | 实测行为 | 脚本策略 |
| --- | --- | --- | --- |
| `AONE_SESSION` | 24h 固定 | 过期后 `/login` 跳 `account.aliyun.com` 经 JS 回调换新票 | 隐藏 iframe 指向轻量 JSON 接口真·静默换票（约 0.6~1s） |
| 阿里云主登录态（`.aliyun.com`） | 主账号最长 72h / RAM 最长 24h（**绝对超时，不滑动**） | 到达上限后必须重新认证 | 顶栏胶囊提示 + 记录原 URL + 重登自动回原位 |

建议在阿里云「账号安全 → 登录保持时间」将主账号会话拉满至 72 小时（RAM 用户在 RAM 全局安全设置最高可调至 24 小时），详见[阿里云官方文档](https://help.aliyun.com/zh/yunxiao/user-guide/how-to-prompt-frequently-for-login-expired)。

## 已知限制

- 浏览器全部关闭后续登停止；重新打开页面或电脑休眠唤醒切回标签页时脚本会立即探活补签
- 阿里云主登录态绝对上限到期后无法绕过人工认证，脚本提供明确提醒与自动回跳原页面
- 设置面板内各项增强功能均可随时独立开关，配置持久保存并跨标签页同步

## 隐私说明

脚本仅在已登录状态下与阿里云官方域（`devops.aliyun.com` 及阿里云 SSO 登录域）通信完成探活与静默换票，草稿仅存于浏览器本地 `localStorage`，不收集、不上传任何数据，无外部代码依赖。

## 开发

见 [CONTRIBUTING.md](CONTRIBUTING.md)。开发调试时控制台过滤 `[云效增强]` 前缀可查看脚本日志。

## License

[MIT](LICENSE)
