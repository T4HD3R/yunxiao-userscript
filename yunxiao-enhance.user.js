// ==UserScript==
// @name         云效增强：暗黑模式 + 自动续登 + Projex 效率工具
// @namespace    https://devops.aliyun.com/
// @version      0.6.0
// @description  云效暗黑模式（修复 Markdown 预览白底并美化排版）、真·静默续登与重登回原位、富文本粘贴 Markdown 自动转排版、Projex 一键复制引用/分支名与草稿防丢
// @author       TAHD3R
// @homepageURL  https://github.com/TAHD3R/yunxiao-userscript
// @supportURL   https://github.com/TAHD3R/yunxiao-userscript/issues
// @icon         https://img.alicdn.com/imgextra/i2/O1CN01nIx1U11JaCIEA0Jix_!!6000000001044-2-tps-240-240.png
// @match        https://devops.aliyun.com/*
// @match        https://codeup.aliyun.com/*
// @match        https://flow.aliyun.com/*
// @connect      devops.aliyun.com
// @connect      account-devops.aliyun.com
// @connect      account.aliyun.com
// @connect      signin.aliyun.com
// @connect      passport.aliyun.com
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_addValueChangeListener
// @grant        GM_xmlhttpRequest
// @run-at       document-start
// @noframes
// @license      MIT
// ==/UserScript==

(() => {
  "use strict";

  const LOG_PREFIX = "[云效增强]";
  const isDevops = location.hostname === "devops.aliyun.com";

  // ============ 配置管理与跨标签页同步 ============
  const DEFAULT_SETTINGS = {
    autoKeepalive: true,
    mdAutoPaste: true,
    mdPreviewBeautify: true,
    workitemQuickCopy: true,
    draftGuard: true,
  };

  const getMode = () => GM_getValue("yxThemeMode", "auto"); // auto | light | dark
  const setMode = (mode) => GM_setValue("yxThemeMode", mode);

  const getSettings = () => {
    const saved = GM_getValue("yxSettings", null);
    if (!saved || typeof saved !== "object") return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...saved };
  };
  const setSetting = (key, value) => {
    const next = { ...getSettings(), [key]: value };
    GM_setValue("yxSettings", next);
    return next;
  };

  // 安全封装 GM_addValueChangeListener（兼容不支持该 API 的脚本管理器）
  const onGMValueChange = (key, cb) => {
    if (typeof GM_addValueChangeListener === "function") {
      GM_addValueChangeListener(key, (_name, oldVal, newVal, remote) => {
        cb(newVal, oldVal, remote);
      });
    }
  };

  // ============ 暗黑模式 + EasyMDE 排版美化 + 扩展 UI 样式 ============
  // invert 打底。contrast(0.92) 抬黑位做表面分层（解决死黑压平），saturate(0.85)
  // 抑制霓虹感。三域均无文档级滚动，filter 放 html 上不破坏 fixed 弹窗。
  // 2026-12 修复：排除浅色皮肤 .CodeMirror.cm-s-easymde / .cm-s-default，避免 Projex
  // Markdown 编辑与预览区被二次反转回纯白底黑字。
  const DARK_CSS = `
    html { filter: invert(1) hue-rotate(180deg) saturate(0.85) brightness(1.02) contrast(0.92); background: #e8e8e8; }
    img, video, picture, canvas, iframe, embed, object, [style*="background-image"] {
      filter: invert(1) hue-rotate(-180deg) contrast(1.087) brightness(0.980) saturate(1.176);
    }
    /* 原生深色容器（代码编辑器）二次还原；显式排除浅色主题 EasyMDE / default */
    .CodeMirror:not(.cm-s-easymde):not(.cm-s-default),
    .monaco-editor, .ace_editor,
    pre:not(.CodeMirror-line):has(> .json-dict),
    pre:not(.CodeMirror-line):has(> code.hljs),
    pre:not(.CodeMirror-line):has(> code[class*="language-"]) {
      filter: invert(1) hue-rotate(-180deg) contrast(1.087) brightness(0.980) saturate(1.176);
    }
    /* EasyMDE 预览区内代码块原本为浅色底，不参与二次反转，防止出现刺眼亮块 */
    .EasyMDEContainer pre,
    .EasyMDEContainer pre:has(> code.hljs),
    .EasyMDEContainer pre:has(> code[class*="language-"]) {
      filter: none !important;
    }
    /* 黑色阴影/遮罩 invert 后变白晕：声明亮色值，经反转渲染为暗色 */
    .next-dialog, .next-overlay-inner, .next-popup, .next-menu, .next-select-dropdown,
    #yx-popover, #yx-toast {
      box-shadow: 0 12px 48px rgba(255,255,255,0.42) !important;
    }
    .next-card { box-shadow: 0 3px 8px rgba(255,255,255,0.06) !important; }
    .next-overlay-backdrop { background: rgba(255,255,255,0.4) !important; }
    /* 原设计即不达标的次级文字：提亮（写的是反转前色值，显示为其反转） */
    span.aone-biz-today-work-workbench-calendar-week,
    div.tb-navigation-search-shortcut,
    span[class*="titleDate"], span[class*="title-date"],
    a[class*="panelcontentTitleLink"],
    div.src--cardLabel--1dmT1M2 { color: #6b6b6b !important; }
    span.search-bar-mask-text,
    .teamix-result .title, .teamix-result .desc { color: #5f5f5f !important; }
    input::placeholder, textarea::placeholder { color: #7f7f7f !important; opacity: 1; }
  `;

  // EasyMDE Markdown 预览排版美化（亮色语义值，暗色下经 html filter 自然协调）
  const MD_PREVIEW_CSS = `
    .EasyMDEContainer .editor-preview,
    .EasyMDEContainer .editor-preview-side {
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif !important;
      font-size: 14px !important;
      line-height: 1.75 !important;
      color: #262626 !important;
      background: #ffffff !important;
      padding: 12px 16px !important;
      overflow-wrap: anywhere !important;
      word-break: break-word !important;
    }
    .EasyMDEContainer .editor-preview > *:first-child,
    .EasyMDEContainer .editor-preview-side > *:first-child { margin-top: 0 !important; }
    .EasyMDEContainer .editor-preview h1, .EasyMDEContainer .editor-preview-side h1 {
      font-size: 20px !important; font-weight: 600 !important; line-height: 1.4 !important;
      margin: 18px 0 10px !important; padding-bottom: 6px !important; border-bottom: 1px solid #eceef2 !important;
    }
    .EasyMDEContainer .editor-preview h2, .EasyMDEContainer .editor-preview-side h2 {
      font-size: 17px !important; font-weight: 600 !important; line-height: 1.45 !important;
      margin: 16px 0 8px !important;
    }
    .EasyMDEContainer .editor-preview h3, .EasyMDEContainer .editor-preview-side h3 {
      font-size: 15px !important; font-weight: 600 !important; line-height: 1.5 !important;
      margin: 14px 0 6px !important;
    }
    .EasyMDEContainer .editor-preview h4, .EasyMDEContainer .editor-preview-side h4 {
      font-size: 14px !important; font-weight: 600 !important; margin: 12px 0 6px !important;
    }
    .EasyMDEContainer .editor-preview p, .EasyMDEContainer .editor-preview-side p {
      margin: 0 0 10px !important;
    }
    .EasyMDEContainer .editor-preview ul, .EasyMDEContainer .editor-preview ol,
    .EasyMDEContainer .editor-preview-side ul, .EasyMDEContainer .editor-preview-side ol {
      padding-left: 1.6em !important; margin: 6px 0 10px !important;
    }
    .EasyMDEContainer .editor-preview ul li { list-style-type: disc !important; }
    .EasyMDEContainer .editor-preview ol li { list-style-type: decimal !important; }
    .EasyMDEContainer .editor-preview li, .EasyMDEContainer .editor-preview-side li {
      margin: 4px 0 !important;
    }
    .EasyMDEContainer .editor-preview blockquote, .EasyMDEContainer .editor-preview-side blockquote {
      margin: 10px 0 !important; padding: 8px 14px !important;
      border-left: 3px solid #d0d5dd !important; background: #f7f8fa !important;
      color: #595959 !important; border-radius: 0 4px 4px 0 !important;
    }
    .EasyMDEContainer .editor-preview code, .EasyMDEContainer .editor-preview-side code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
      font-size: 12.5px !important; background: #f2f4f7 !important; color: #c7254e !important;
      padding: 1px 5px !important; border-radius: 3px !important;
    }
    .EasyMDEContainer .editor-preview pre, .EasyMDEContainer .editor-preview-side pre {
      background: #f5f6f8 !important; border: 1px solid #e6e8ec !important;
      border-radius: 6px !important; padding: 10px 14px !important;
      margin: 10px 0 !important; overflow-x: auto !important; line-height: 1.55 !important;
    }
    .EasyMDEContainer .editor-preview pre code, .EasyMDEContainer .editor-preview-side pre code {
      background: transparent !important; color: #262626 !important; padding: 0 !important;
    }
    .EasyMDEContainer .editor-preview table, .EasyMDEContainer .editor-preview-side table {
      border-collapse: collapse !important; width: 100% !important; margin: 10px 0 !important;
      font-size: 13px !important;
    }
    .EasyMDEContainer .editor-preview th, .EasyMDEContainer .editor-preview td,
    .EasyMDEContainer .editor-preview-side th, .EasyMDEContainer .editor-preview-side td {
      border: 1px solid #e5e6eb !important; padding: 6px 10px !important; text-align: left !important;
    }
    .EasyMDEContainer .editor-preview th, .EasyMDEContainer .editor-preview-side th {
      background: #f5f6f8 !important; font-weight: 600 !important;
    }
    .EasyMDEContainer .editor-preview a, .EasyMDEContainer .editor-preview-side a {
      color: #1b9aee !important; text-decoration: none !important;
    }
    .EasyMDEContainer .editor-preview a:hover, .EasyMDEContainer .editor-preview-side a:hover {
      text-decoration: underline !important;
    }
    .EasyMDEContainer .editor-preview hr, .EasyMDEContainer .editor-preview-side hr {
      border: 0 !important; border-top: 1px solid #e5e6eb !important; margin: 14px 0 !important;
    }
  `;

  // 扩展自身 UI 样式（全亮色语义值，暗色下经 html filter 自然同步）
  const UI_CSS = (tipBg, tipFg) => `
    #yx-theme-toggle { position: relative; }
    #yx-theme-toggle::after {
      content: attr(data-tip); display: none; position: absolute; z-index: 10000;
      top: calc(100% + 10px); left: 50%; transform: translateX(-50%);
      background: ${tipBg}; color: ${tipFg}; font-size: 12px; line-height: 1;
      padding: 8px 12px; border-radius: 4px; white-space: nowrap; pointer-events: none;
    }
    #yx-theme-toggle::before {
      content: ""; display: none; position: absolute; z-index: 10000;
      top: calc(100% + 4px); left: 50%; transform: translateX(-50%);
      border: 6px solid transparent; border-bottom-color: ${tipBg}; pointer-events: none;
    }
    #yx-theme-toggle:hover::after, #yx-theme-toggle:hover::before { display: block; }
    #yx-theme-toggle .yx-status-dot {
      position: absolute; right: 4px; bottom: 4px; width: 6px; height: 6px;
      border-radius: 50%; background: #23b066; pointer-events: none;
      box-shadow: 0 0 0 1.5px #ffffff;
    }
    #yx-theme-toggle.yx-state-refreshing .yx-status-dot { background: #fa8c16; }
    #yx-theme-toggle.yx-state-expired .yx-status-dot { background: #e53935; }
    #yx-theme-toggle.yx-state-unknown .yx-status-dot { background: #9aa0a6; }

    #yx-expired-pill {
      display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px;
      margin: 0 4px; border-radius: 13px; background: #fff1f0; border: 1px solid #ffa39e;
      color: #cf1322; font-size: 12px; font-weight: 500; cursor: pointer; white-space: nowrap;
      user-select: none; transition: background 0.15s;
    }
    #yx-expired-pill:hover { background: #ffccc7; }
    #yx-expired-pill.yx-floating {
      position: fixed; top: 12px; right: 16px; z-index: 10002;
      box-shadow: 0 4px 16px rgba(0,0,0,0.14);
    }

    #yx-popover {
      position: fixed; top: 52px; right: 16px; width: 300px; z-index: 10005;
      background: #ffffff; color: #1f2329; border: 1px solid #e5e6eb; border-radius: 8px;
      box-shadow: 0 8px 28px rgba(0,0,0,0.14); padding: 14px 16px;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif;
      font-size: 13px; line-height: 1.5; display: none;
    }
    #yx-popover.yx-open { display: block; }
    #yx-popover .yx-pop-head {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #f0f1f4;
    }
    #yx-popover .yx-pop-title { font-weight: 600; font-size: 14px; color: #1f2329; }
    #yx-popover .yx-pop-ver { font-size: 11px; color: #8c959f; }
    #yx-popover .yx-section { margin-bottom: 12px; }
    #yx-popover .yx-section:last-child { margin-bottom: 0; }
    #yx-popover .yx-sec-label {
      font-size: 11px; font-weight: 600; color: #8c959f; margin-bottom: 6px; letter-spacing: 0.3px;
    }
    #yx-popover .yx-seg {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
      background: #f2f3f5; padding: 3px; border-radius: 6px;
    }
    #yx-popover .yx-seg button {
      border: 0; background: transparent; color: #4e5969; font-size: 12px;
      padding: 5px 0; border-radius: 4px; cursor: pointer; font-weight: 500;
    }
    #yx-popover .yx-seg button.yx-active {
      background: #ffffff; color: #1b9aee; box-shadow: 0 1px 2px rgba(0,0,0,0.08);
    }
    #yx-popover .yx-auth-box {
      background: #f7f8fa; border: 1px solid #eceef2; border-radius: 6px; padding: 8px 10px;
      font-size: 12px; color: #4e5969;
    }
    #yx-popover .yx-auth-row {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px;
    }
    #yx-popover .yx-auth-row:last-of-type { margin-bottom: 0; }
    #yx-popover .yx-badge {
      display: inline-block; padding: 1px 7px; border-radius: 10px; font-size: 11px; font-weight: 500;
    }
    #yx-popover .yx-badge-ok { background: #e8f7ee; color: #18794e; }
    #yx-popover .yx-badge-refreshing { background: #fff7e6; color: #d46b08; }
    #yx-popover .yx-badge-expired { background: #fff1f0; color: #cf1322; }
    #yx-popover .yx-badge-unknown { background: #f0f1f4; color: #646a73; }
    #yx-popover .yx-btn-row { display: flex; gap: 6px; margin-top: 8px; }
    #yx-popover .yx-btn {
      flex: 1; height: 28px; border-radius: 5px; border: 1px solid #d9dce3;
      background: #ffffff; color: #1f2329; font-size: 12px; cursor: pointer;
    }
    #yx-popover .yx-btn:hover { border-color: #1b9aee; color: #1b9aee; }
    #yx-popover .yx-btn-primary {
      background: #e6f4ff; border-color: #91caff; color: #0958d9; font-weight: 500;
    }
    #yx-popover .yx-btn-primary:hover { background: #bae0ff; border-color: #69b1ff; color: #003eb3; }
    #yx-popover .yx-toggle-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 5px 0; cursor: pointer; user-select: none; color: #1f2329;
    }
    #yx-popover .yx-toggle-row input { cursor: pointer; accent-color: #1b9aee; width: 15px; height: 15px; }

    #yx-toast {
      position: fixed; top: 56px; left: 50%; transform: translateX(-50%) translateY(-8px);
      z-index: 10010; background: #1f2329; color: #ffffff; font-size: 12px;
      padding: 7px 14px; border-radius: 6px; pointer-events: none; opacity: 0;
      transition: opacity 0.18s ease, transform 0.18s ease; white-space: nowrap;
      box-shadow: 0 4px 16px rgba(0,0,0,0.2);
    }
    #yx-toast.yx-show { opacity: 1; transform: translateX(-50%) translateY(0); }

    .yx-md-convert-btn {
      display: inline-flex; align-items: center; gap: 3px; height: 24px; padding: 0 8px;
      margin-right: 6px; border-radius: 4px; border: 1px solid #d9dce3; background: #ffffff;
      color: #4e5969; font-size: 12px; line-height: 1; cursor: pointer; user-select: none;
      vertical-align: middle; transition: all 0.15s;
    }
    .yx-md-convert-btn:hover { border-color: #1b9aee; color: #1b9aee; background: #f0f9ff; }

    .yx-copy-btn {
      display: inline-flex; align-items: center; justify-content: center; height: 22px;
      padding: 0 6px; margin-left: 4px; border-radius: 4px; border: 1px solid transparent;
      background: transparent; color: #646a73; font-size: 11px; font-weight: 500;
      cursor: pointer; user-select: none; line-height: 1; vertical-align: middle;
    }
    .yx-copy-btn:hover { background: #f0f1f4; color: #1b9aee; border-color: #e5e6eb; }

    .yx-draft-banner {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 6px 12px; margin-bottom: 6px; border-radius: 5px;
      background: #f0f9ff; border: 1px solid #bae0ff; color: #0958d9; font-size: 12px;
    }
    .yx-draft-banner .yx-draft-actions { display: inline-flex; gap: 6px; flex-shrink: 0; }
    .yx-draft-banner button {
      border: 1px solid #91caff; background: #ffffff; color: #0958d9; border-radius: 4px;
      padding: 2px 8px; font-size: 12px; cursor: pointer;
    }
    .yx-draft-banner button:hover { background: #e6f4ff; }
    .yx-draft-banner button.yx-draft-dismiss {
      border-color: transparent; background: transparent; color: #646a73;
    }
    .yx-draft-banner button.yx-draft-dismiss:hover { background: rgba(0,0,0,0.05); color: #1f2329; }
  `;

  const styleEl = document.createElement("style");
  styleEl.id = "yx-dark-style";

  const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
  const resolvedDark = () => {
    const mode = getMode();
    return mode === "dark" || (mode === "auto" && systemDark());
  };

  const applyStyles = () => {
    const dark = resolvedDark();
    const s = getSettings();
    let css = "";
    if (dark) css += DARK_CSS;
    if (s.mdPreviewBeautify) css += MD_PREVIEW_CSS;
    css += UI_CSS(dark ? "#dcdcdc" : "#2b2b2b", dark ? "#131313" : "#e8e8e8");
    styleEl.textContent = css;
    if (!styleEl.parentNode) document.documentElement.appendChild(styleEl);
  };

  applyStyles();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (getMode() === "auto") {
      applyStyles();
      renderPopover();
    }
  });

  // ============ 轻量 Toast ============
  let toastEl = null;
  let toastTimer = null;
  const showToast = (msg, duration = 2400) => {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "yx-toast";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("yx-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl?.classList.remove("yx-show"), duration);
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`已复制${label}`);
      return true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;left:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      showToast(ok ? `已复制${label}` : "复制失败，请检查剪贴板权限");
      return ok;
    }
  };

  // ============ 油猴菜单（支持动态刷新 ✓ 状态） ============
  let menuIds = [];
  const refreshMenuCommands = () => {
    if (typeof GM_unregisterMenuCommand === "function") {
      for (const id of menuIds) {
        try {
          GM_unregisterMenuCommand(id);
        } catch {
          /* 忽略旧管理器异常 */
        }
      }
      menuIds = [];
    } else if (menuIds.length > 0) {
      return; // 不支持反注册时避免重复追加菜单项
    }

    const cur = getMode();
    const labels = { auto: "跟随系统", light: "亮色", dark: "暗色" };
    for (const mode of ["auto", "light", "dark"]) {
      menuIds.push(
        GM_registerMenuCommand(`主题：${labels[mode]}${cur === mode ? " ✓" : ""}`, () => {
          setMode(mode);
          applyStyles();
          renderToggle();
          renderPopover();
          refreshMenuCommands();
          console.info(`${LOG_PREFIX} 主题已切换为 ${mode}`);
        })
      );
    }
    menuIds.push(
      GM_registerMenuCommand("打开设置与续登面板", () => {
        openPopover(true);
      })
    );
    menuIds.push(
      GM_registerMenuCommand("立即检测登录会话", () => {
        ensureAlive({ force: true, reason: "menu" }).then((r) => {
          showToast(
            r.state === "ok"
              ? "会话状态正常"
              : r.state === "recovered"
                ? "已通过 SSO 静默恢复会话"
                : r.state === "expired"
                  ? "主账号会话已过期，请重新登录"
                  : `检测异常：${r.detail || r.state}`
          );
        });
      })
    );
  };

  // ============ 自动续登与重登回原位 ============
  // 2026-12 真实链路核验：
  //   1. 主账号最长 72h / RAM 最长 24h 为服务端绝对过期上限，不可滑动延寿
  //   2. devops /metric 接口掉线时返回 302 → account-devops/login 而非 401，需校验 finalUrl + JSON
  //   3. AONE_SESSION 过期但阿里云主 SSO 仍有效时，account.aliyun.com/login/login.htm 通过 JS
  //      回调 account-devops 换票，GM_xmlhttpRequest 无法执行 JS；须用隐藏 iframe 加载并回收
  //   4. 跨标签页共享探活/换票锁与恢复事件，任一标签重登后旧标签自动自愈
  const HOST = "https://devops.aliyun.com";
  const TB_KEEPALIVE_URL =
    HOST + "/metric/api/card/project/workitem-done-distribution?phases=100&types=1,3&timeUsage=";
  const LOGIN_ENTRY_URL = HOST + "/login?next_url=";
  const LOGIN_HOST_RE =
    /account-devops\.aliyun\.com|account\.aliyun\.com|signin\.aliyun\.com|passport\.aliyun\.com|\/login(\?|$|\.htm)/i;

  const PROBE_INTERVAL = 20 * 60 * 1000;
  const VISIBILITY_MIN_GAP = 2 * 60 * 1000;
  const TICK_INTERVAL = 5 * 60 * 1000;
  const REFRESH_LOCK_TTL = 30 * 1000;
  const RETURN_URL_TTL = 10 * 60 * 1000;

  const authState = {
    status: "unknown", // unknown | ok | refreshing | expired
    recoveries: 0,
    lastDetail: "",
    inFlight: null,
  };

  const gmFetch = (url) =>
    new Promise((resolve) => {
      GM_xmlhttpRequest({
        method: "GET",
        url,
        anonymous: false,
        timeout: 15000,
        onload: (r) =>
          resolve({
            status: r.status,
            finalUrl: r.finalUrl || "",
            text: r.responseText || "",
          }),
        onerror: () => resolve({ status: 0, finalUrl: "", text: "", err: "network" }),
        ontimeout: () => resolve({ status: 0, finalUrl: "", text: "", err: "timeout" }),
      });
    });

  // 严格探活：仅当返回 200 + 未跳登录域 + JSON isSuccessful === true 才算有效
  const probeAuth = async () => {
    const r = await gmFetch(TB_KEEPALIVE_URL);
    if (r.err) return { state: "error", detail: r.err };
    if (r.status === 401 || r.status === 302 || LOGIN_HOST_RE.test(r.finalUrl)) {
      return { state: "unauthorized", detail: `${r.status} ${r.finalUrl.slice(0, 80)}` };
    }
    if (r.status === 200 && r.finalUrl.startsWith(HOST + "/")) {
      try {
        const data = JSON.parse(r.text);
        if (data?.isSuccessful === true) return { state: "ok", detail: "200 json" };
        if (data?.errorCode === "Unauthorized" || data?.statusCode === 401) {
          return { state: "unauthorized", detail: "json unauthorized" };
        }
        return { state: "error", detail: `unexpected json(${data?.statusCode ?? "?"})` };
      } catch {
        // 返回非 JSON（例如被代理或登录 HTML 页劫持）
        if (/阿里云登录|account\.aliyun\.com|login/i.test(r.text.slice(0, 600))) {
          return { state: "unauthorized", detail: "200 login html" };
        }
        return { state: "error", detail: "invalid json" };
      }
    }
    return { state: "error", detail: `http ${r.status}` };
  };

  // 通过隐藏 iframe 执行完整 SSO JS 跳转链换票（next_url 指向轻量 JSON 接口，零 SPA 开销）
  const silentIframeRefresh = () =>
    new Promise((resolve) => {
      if (!document.body) {
        resolve({ ok: false, reason: "no_body" });
        return;
      }

      const now = Date.now();
      const lockTs = GM_getValue("yxRefreshLock", 0);
      if (now - lockTs < REFRESH_LOCK_TTL) {
        // 另一个标签页正在换票，短等后复查
        setTimeout(async () => {
          const recheck = await probeAuth();
          resolve({ ok: recheck.state === "ok", reason: recheck.state === "ok" ? "peer_tab" : recheck.detail });
        }, 2500);
        return;
      }
      GM_setValue("yxRefreshLock", now);

      const iframe = document.createElement("iframe");
      iframe.style.cssText =
        "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:-9999px;border:0;";
      iframe.setAttribute("aria-hidden", "true");
      iframe.tabIndex = -1;

      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        iframe.remove();
        GM_setValue("yxRefreshLock", 0);
        resolve(result);
      };

      const timeoutId = setTimeout(async () => {
        const finalCheck = await probeAuth();
        done({
          ok: finalCheck.state === "ok",
          reason: finalCheck.state === "ok" ? "timeout_verified" : "sso_expired",
        });
      }, 12000);

      let loadCount = 0;
      iframe.addEventListener("load", () => {
        loadCount++;
        let href = "";
        let body = "";
        try {
          href = iframe.contentWindow?.location?.href || "";
          body = (iframe.contentDocument?.body?.textContent || "").slice(0, 300);
        } catch {
          /* 跨域中转页（如 account.aliyun.com），等待其 JS 跳转回来 */
        }

        if (href.startsWith(HOST + "/metric/") && body.includes('"isSuccessful":true')) {
          done({ ok: true, reason: "iframe_direct" });
          return;
        }
        if (href.startsWith(HOST + "/") && !LOGIN_HOST_RE.test(href)) {
          probeAuth().then((p) => {
            if (p.state === "ok") done({ ok: true, reason: "iframe_probed" });
          });
          return;
        }
        // 在 codeup/flow 域名上 iframe 跳回 devops 时跨域不可读 href，需主动探活核验
        if (!isDevops && loadCount >= 1) {
          setTimeout(() => {
            if (settled) return;
            probeAuth().then((p) => {
              if (p.state === "ok") done({ ok: true, reason: "cross_host_verified" });
            });
          }, 800);
        }
      });

      iframe.src = LOGIN_ENTRY_URL + encodeURIComponent(TB_KEEPALIVE_URL);
      document.body.appendChild(iframe);
    });

  const setAuthUIState = (status, detail = "") => {
    authState.status = status;
    authState.lastDetail = detail;
    renderToggle();
    renderExpiredPill();
    renderPopover();
  };

  const triggerManualRelogin = () => {
    const returnUrl = location.href;
    GM_setValue("yxReturnUrl", { url: returnUrl, ts: Date.now() });
    location.href = LOGIN_ENTRY_URL + encodeURIComponent(returnUrl);
  };

  // 重登回跳兜底：防止阿里云登录成功后强行甩回 /workbench 或 /projects/
  const checkReturnRedirect = () => {
    if (!isDevops) return;
    const saved = GM_getValue("yxReturnUrl", null);
    if (!saved || !saved.url) return;
    if (Date.now() - (saved.ts || 0) > RETURN_URL_TTL) {
      GM_setValue("yxReturnUrl", null);
      return;
    }
    const isLanding = /^\/(workbench|projects)?\/?$/.test(location.pathname);
    const targetIsSpecific =
      saved.url.startsWith(HOST + "/projex/") && saved.url !== location.href;
    if (isLanding && targetIsSpecific) {
      GM_setValue("yxReturnUrl", null);
      console.info(`${LOG_PREFIX} 重登成功，自动回到原页面：${saved.url}`);
      location.replace(saved.url);
    } else if (saved.url === location.href) {
      GM_setValue("yxReturnUrl", null);
    }
  };

  const ensureAlive = ({ force = false, reason = "tick" } = {}) => {
    if (!force && !getSettings().autoKeepalive) return Promise.resolve({ state: "disabled" });
    if (authState.inFlight) return authState.inFlight;

    const now = Date.now();
    const lastOk = GM_getValue("yxLastProbeOk", 0);
    if (!force && authState.status !== "expired" && now - lastOk < PROBE_INTERVAL) {
      if (authState.status === "unknown") setAuthUIState("ok", "cached");
      return Promise.resolve({ state: "ok", detail: "throttled" });
    }

    const run = (async () => {
      const p = await probeAuth();
      if (p.state === "ok") {
        const ts = Date.now();
        GM_setValue("yxLastProbeOk", ts);
        if (authState.status === "expired") {
          GM_setValue("yxAuthEvent", { status: "ok", ts });
        }
        setAuthUIState("ok", p.detail);
        return { state: "ok", detail: p.detail };
      }

      if (p.state === "error") {
        console.warn(`${LOG_PREFIX} 探活网络异常（${reason}）：${p.detail}`);
        authState.lastDetail = p.detail;
        renderPopover();
        return { state: "error", detail: p.detail };
      }

      // 探活确认掉线 → 走隐藏 iframe 真·静默换票
      setAuthUIState("refreshing", "SSO 静默换票中…");
      console.info(`${LOG_PREFIX} 检测到会话失效（${reason}: ${p.detail}），尝试静默换票…`);
      const res = await silentIframeRefresh();
      if (res.ok) {
        const ts = Date.now();
        authState.recoveries++;
        GM_setValue("yxLastProbeOk", ts);
        GM_setValue("yxLastRefreshOk", ts);
        GM_setValue("yxAuthEvent", { status: "ok", ts });
        setAuthUIState("ok", `recovered(${res.reason})`);
        console.info(`${LOG_PREFIX} 已通过 SSO 静默恢复会话（第 ${authState.recoveries} 次，${res.reason}）`);
        showToast("云效会话已自动静默续期");
        return { state: "recovered", detail: res.reason };
      }

      // 主账号 72h / RAM 硬上限已到期，需人工重登
      GM_setValue("yxAuthEvent", { status: "expired", ts: Date.now() });
      setAuthUIState("expired", res.reason);
      console.warn(`${LOG_PREFIX} 自动续登失败（${res.reason}），主登录态已过期，请点击右上角重新登录`);
      return { state: "expired", detail: res.reason };
    })();

    authState.inFlight = run.finally(() => {
      authState.inFlight = null;
    });
    return authState.inFlight;
  };

  // 跨标签页监听登录恢复/过期事件
  onGMValueChange("yxAuthEvent", (ev) => {
    if (!ev || typeof ev !== "object") return;
    if (ev.status === "ok" && authState.status === "expired") {
      setAuthUIState("ok", "peer_recovered");
      showToast("检测到其他标签页已重新登录，会话已恢复");
    } else if (ev.status === "expired" && authState.status !== "expired") {
      setAuthUIState("expired", "peer_expired");
    }
  });

  onGMValueChange("yxThemeMode", () => {
    applyStyles();
    renderToggle();
    renderPopover();
    refreshMenuCommands();
  });

  onGMValueChange("yxSettings", () => {
    applyStyles();
    renderPopover();
  });

  // ============ 导航栏入口 + 过期胶囊 + 轻量设置 Popover ============
  const TOGGLE_ICONS = { auto: "◐", dark: "☾", light: "☀" };
  const TOGGLE_LABELS = { auto: "跟随系统", dark: "暗色", light: "亮色" };
  let toggleBtn = null;
  let expiredPill = null;
  let popoverEl = null;

  const fmtTime = (ts) => (ts ? new Date(ts).toLocaleString() : "从未");

  const renderToggle = () => {
    if (!toggleBtn) return;
    const mode = getMode();
    const stateText = {
      ok: "正常",
      refreshing: "续期中",
      expired: "已过期",
      unknown: "待检测",
    }[authState.status];
    const tip = `主题：${TOGGLE_LABELS[mode]} · 会话：${stateText}（左键切主题 / 右键打开面板）`;
    toggleBtn.querySelector(".yx-icon").textContent = TOGGLE_ICONS[mode];
    toggleBtn.dataset.tip = tip;
    toggleBtn.setAttribute("aria-label", tip);
    toggleBtn.className = `tb-navigation-entrance yx-state-${authState.status}`;
  };

  const renderExpiredPill = () => {
    if (!document.body) return;
    if (authState.status !== "expired") {
      if (expiredPill) {
        expiredPill.remove();
        expiredPill = null;
      }
      return;
    }
    if (!expiredPill) {
      const pill = document.createElement("button");
      pill.id = "yx-expired-pill";
      pill.type = "button";
      pill.textContent = "会话已过期 · 去登录";
      pill.title = "点击重新登录，完成后自动回到当前页面";
      pill.addEventListener("click", triggerManualRelogin);
      expiredPill = pill;
    }
    if (toggleBtn && toggleBtn.parentNode) {
      expiredPill.classList.remove("yx-floating");
      if (expiredPill.parentNode !== toggleBtn.parentNode) {
        toggleBtn.parentNode.insertBefore(expiredPill, toggleBtn.nextSibling);
      }
    } else {
      expiredPill.classList.add("yx-floating");
      if (!expiredPill.parentNode) document.body.appendChild(expiredPill);
    }
  };

  const ensurePopover = () => {
    if (popoverEl || !document.body) return popoverEl;
    const el = document.createElement("div");
    el.id = "yx-popover";
    el.innerHTML = `
      <div class="yx-pop-head">
        <span class="yx-pop-title">云效增强</span>
        <span class="yx-pop-ver">v0.6.0</span>
      </div>
      <div class="yx-section">
        <div class="yx-sec-label">主题模式</div>
        <div class="yx-seg" data-yx-seg="theme">
          <button type="button" data-mode="auto">◐ 跟随系统</button>
          <button type="button" data-mode="dark">☾ 暗色</button>
          <button type="button" data-mode="light">☀ 亮色</button>
        </div>
      </div>
      <div class="yx-section">
        <div class="yx-sec-label">会话续登</div>
        <div class="yx-auth-box">
          <div class="yx-auth-row">
            <span>当前状态</span>
            <span class="yx-badge" data-yx="auth-badge">待检测</span>
          </div>
          <div class="yx-auth-row">
            <span>上次探活</span>
            <span data-yx="last-probe">从未</span>
          </div>
          <div class="yx-auth-row">
            <span>上次静默换票</span>
            <span data-yx="last-refresh">从未</span>
          </div>
          <div class="yx-btn-row">
            <button type="button" class="yx-btn" data-yx="btn-probe">立即检测</button>
            <button type="button" class="yx-btn yx-btn-primary" data-yx="btn-relogin">重登并回本页</button>
          </div>
        </div>
      </div>
      <div class="yx-section">
        <div class="yx-sec-label">增强开关</div>
        <label class="yx-toggle-row">
          <span>自动续登与掉线提醒</span>
          <input type="checkbox" data-setting="autoKeepalive">
        </label>
        <label class="yx-toggle-row">
          <span>富文本粘贴 Markdown 自动排版</span>
          <input type="checkbox" data-setting="mdAutoPaste">
        </label>
        <label class="yx-toggle-row">
          <span>Markdown 预览排版美化</span>
          <input type="checkbox" data-setting="mdPreviewBeautify">
        </label>
        <label class="yx-toggle-row">
          <span>需求/缺陷一键复制引用与分支</span>
          <input type="checkbox" data-setting="workitemQuickCopy">
        </label>
        <label class="yx-toggle-row">
          <span>描述与评论防丢草稿箱</span>
          <input type="checkbox" data-setting="draftGuard">
        </label>
      </div>
    `;

    el.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setMode(btn.dataset.mode);
        applyStyles();
        renderToggle();
        renderPopover();
        refreshMenuCommands();
      });
    });

    el.querySelector('[data-yx="btn-probe"]').addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = "检测中…";
      const r = await ensureAlive({ force: true, reason: "panel" });
      btn.disabled = false;
      btn.textContent = "立即检测";
      renderPopover();
      showToast(
        r.state === "ok"
          ? "会话状态正常"
          : r.state === "recovered"
            ? "已静默续期成功"
            : r.state === "expired"
              ? "会话已过期，请点击重登"
              : `检测异常：${r.detail || r.state}`
      );
    });

    el.querySelector('[data-yx="btn-relogin"]').addEventListener("click", triggerManualRelogin);

    el.querySelectorAll("input[data-setting]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const key = chk.dataset.setting;
        setSetting(key, chk.checked);
        applyStyles();
        if (key === "workitemQuickCopy") scanWorkitemCopyButtons();
        showToast(`${chk.checked ? "已开启" : "已关闭"}设置`);
      });
    });

    document.addEventListener("click", (e) => {
      if (!el.classList.contains("yx-open")) return;
      if (el.contains(e.target) || toggleBtn?.contains(e.target)) return;
      el.classList.remove("yx-open");
    });

    document.body.appendChild(el);
    popoverEl = el;
    return el;
  };

  const renderPopover = () => {
    if (!popoverEl) return;
    const mode = getMode();
    popoverEl.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.classList.toggle("yx-active", btn.dataset.mode === mode);
    });

    const badge = popoverEl.querySelector('[data-yx="auth-badge"]');
    const map = {
      ok: ["正常", "yx-badge-ok"],
      refreshing: ["静默续期中", "yx-badge-refreshing"],
      expired: ["已过期", "yx-badge-expired"],
      unknown: ["待检测", "yx-badge-unknown"],
    };
    const [text, cls] = map[authState.status] || map.unknown;
    badge.textContent = text;
    badge.className = `yx-badge ${cls}`;

    popoverEl.querySelector('[data-yx="last-probe"]').textContent = fmtTime(GM_getValue("yxLastProbeOk", 0));
    popoverEl.querySelector('[data-yx="last-refresh"]').textContent = fmtTime(GM_getValue("yxLastRefreshOk", 0));

    const s = getSettings();
    popoverEl.querySelectorAll("input[data-setting]").forEach((chk) => {
      chk.checked = Boolean(s[chk.dataset.setting]);
    });
  };

  const openPopover = (forceOpen = false) => {
    const el = ensurePopover();
    if (!el) return;
    if (toggleBtn) {
      const rect = toggleBtn.getBoundingClientRect();
      el.style.top = `${Math.round(rect.bottom + 8)}px`;
      el.style.right = `${Math.max(12, Math.round(window.innerWidth - rect.right))}px`;
    }
    const willOpen = forceOpen ? true : !el.classList.contains("yx-open");
    el.classList.toggle("yx-open", willOpen);
    if (willOpen) renderPopover();
  };

  const injectToggle = () => {
    if (document.getElementById("yx-theme-toggle")) return true;
    const bar = document.querySelector(".system-bar-right");
    const avatar = bar?.querySelector(".tb-navigation-avatar");
    if (!bar || !avatar) return false;
    const btn = document.createElement("div");
    btn.id = "yx-theme-toggle";
    btn.className = "tb-navigation-entrance";
    btn.style.cssText =
      "width:32px;height:32px;border-radius:4px;display:flex;align-items:center;justify-content:center;" +
      "cursor:pointer;color:#8f8f8f;font-size:16px;background:transparent;";
    const icon = document.createElement("span");
    icon.className = "yx-icon";
    const dot = document.createElement("span");
    dot.className = "yx-status-dot";
    btn.append(icon, dot);
    btn.addEventListener("mouseenter", () => {
      btn.style.background = "rgba(128,128,128,0.25)";
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.background = "transparent";
    });
    btn.addEventListener("click", (e) => {
      if (e.altKey || e.shiftKey) {
        openPopover();
        return;
      }
      const order = ["auto", "dark", "light"];
      setMode(order[(order.indexOf(getMode()) + 1) % 3]);
      applyStyles();
      renderToggle();
      renderPopover();
      refreshMenuCommands();
    });
    btn.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      openPopover();
    });
    avatar.parentElement.parentNode.insertBefore(btn, avatar.parentElement.nextSibling);
    toggleBtn = btn;
    renderToggle();
    renderExpiredPill();
    return true;
  };

  // ============ 轻量零依赖 Markdown → HTML 转换器（面向 Cangjie 富文本） ============
  const escapeHtml = (s) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const sanitizeUrl = (url) => {
    const trimmed = url.trim();
    if (/^(https?:|mailto:)/i.test(trimmed)) return escapeHtml(trimmed);
    return "";
  };

  const renderInline = (raw) => {
    const codeSpans = [];
    // 先提取行内代码防止内部符号被误解析
    let text = raw.replace(/`([^`\n]+)`/g, (_m, code) => {
      const idx = codeSpans.push(`<code>${escapeHtml(code)}</code>`) - 1;
      return `\uE000CODE${idx}\uE000`;
    });
    text = escapeHtml(text);
    // 链接与图片（图片降级为链接文本，避免外链破图）
    text = text.replace(/!?\[([^\]\n]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (m, label, url) => {
      const safe = sanitizeUrl(url);
      if (!safe) return m;
      return `<a href="${safe}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });
    // 粗斜体 / 粗体 / 斜体 / 删除线
    text = text.replace(/\*\*\*([^*\n]+)\*\*\*/g, "<strong><em>$1</em></strong>");
    text = text.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/(^|[\s(（【：:])__([^_\n]+)__(?=[\s)）】，。；：:,.!?]|$)/g, "$1<strong>$2</strong>");
    text = text.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    text = text.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
    // 还原行内代码
    text = text.replace(/\uE000CODE(\d+)\uE000/g, (_m, i) => codeSpans[Number(i)]);
    return text;
  };

  const isTableSep = (line) => /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line);
  const splitTableRow = (line) =>
    line
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((c) => c.trim());

  const markdownToHtml = (src) => {
    const lines = src.replace(/\r\n?/g, "\n").split("\n");
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // 空行
      if (/^\s*$/.test(line)) {
        i++;
        continue;
      }

      // 围栏代码块
      const fence = line.match(/^\s*(`{3,}|~{3,})([^\n]*)$/);
      if (fence) {
        const marker = fence[1][0];
        const minLen = fence[1].length;
        const codeLines = [];
        i++;
        while (i < lines.length && !new RegExp(`^\\s*${marker}{${minLen},}\\s*$`).test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        continue;
      }

      // 标题
      const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
      if (heading) {
        const lvl = heading[1].length;
        out.push(`<h${lvl}>${renderInline(heading[2])}</h${lvl}>`);
        i++;
        continue;
      }

      // 分割线
      if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) {
        out.push("<hr>");
        i++;
        continue;
      }

      // GFM 表格
      if (line.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const headers = splitTableRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes("|") && !/^\s*$/.test(lines[i])) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join("")}</tr></thead>`;
        const tbody = rows.length
          ? `<tbody>${rows
              .map((r) => `<tr>${headers.map((_, idx) => `<td>${renderInline(r[idx] || "")}</td>`).join("")}</tr>`)
              .join("")}</tbody>`
          : "";
        out.push(`<table>${thead}${tbody}</table>`);
        continue;
      }

      // 引用块
      if (/^\s*>\s?/.test(line)) {
        const qLines = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          qLines.push(lines[i].replace(/^\s*>\s?/, ""));
          i++;
        }
        out.push(`<blockquote>${markdownToHtml(qLines.join("\n"))}</blockquote>`);
        continue;
      }

      // 无序 / 有序列表
      const ulMatch = line.match(/^(\s*)[-*+]\s+(.*)$/);
      const olMatch = line.match(/^(\s*)\d+[.)]\s+(.*)$/);
      if (ulMatch || olMatch) {
        const isOl = Boolean(olMatch);
        const tag = isOl ? "ol" : "ul";
        const itemRe = isOl ? /^(\s*)\d+[.)]\s+(.*)$/ : /^(\s*)[-*+]\s+(.*)$/;
        const items = [];
        while (i < lines.length) {
          const m = lines[i].match(itemRe);
          if (!m) break;
          let body = m[2];
          if (!isOl) {
            body = body.replace(/^\[ \]\s+/, "☐ ").replace(/^\[[xX]\]\s+/, "☑ ");
          }
          i++;
          // 续行缩进合并到当前列表项
          while (
            i < lines.length &&
            /^\s{2,}\S/.test(lines[i]) &&
            !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i]) &&
            !/^\s*(`{3,}|#{1,6}\s|>)/.test(lines[i])
          ) {
            body += "\n" + lines[i].trim();
            i++;
          }
          items.push(`<li>${body.split("\n").map(renderInline).join("<br>")}</li>`);
        }
        out.push(`<${tag}>${items.join("")}</${tag}>`);
        continue;
      }

      // 普通段落
      const pLines = [];
      while (
        i < lines.length &&
        !/^\s*$/.test(lines[i]) &&
        !/^\s*(`{3,}|~{3,}|#{1,6}\s|>\s?|[-*+]\s|\d+[.)]\s|(?:[-*_]\s*){3,}$)/.test(lines[i]) &&
        !(lines[i].includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1]))
      ) {
        pLines.push(lines[i]);
        i++;
      }
      if (pLines.length) {
        out.push(`<p>${pLines.map(renderInline).join("<br>")}</p>`);
      }
    }

    return out.join("");
  };

  // 保守精确的 Markdown 启发式检测：避免误伤普通文本、JSON、代码堆栈
  const looksLikeMarkdown = (text) => {
    if (!text || text.length < 4) return false;
    const trimmed = text.trim();
    if (!trimmed) return false;
    // 排除纯 JSON 或 HTML 源码片段
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        JSON.parse(trimmed);
        return false;
      } catch {
        /* 非合法 JSON，继续判断 */
      }
    }
    if (/^<[a-z][\s\S]*>$/i.test(trimmed)) return false;

    // 强特征：标题行 / 围栏代码块 / GFM 表格
    if (/^#{1,6}\s+\S/m.test(trimmed)) return true;
    if (/^\s*```[\w-]*\s*$/m.test(trimmed)) return true;
    if (/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/m.test(trimmed)) return true;

    // 组合特征：至少命中 2 项
    let score = 0;
    if (/\*\*[^*\n]{1,120}\*\*/.test(trimmed)) score++;
    if (/`[^`\n]{1,80}`/.test(trimmed)) score++;
    if (/\[[^\]\n]{1,120}\]\(https?:\/\/[^\s)]+\)/.test(trimmed)) score++;
    if ((trimmed.match(/^\s*[-*+]\s+\S/gm) || []).length >= 2) score++;
    if ((trimmed.match(/^\s*\d+\.\s+\S/gm) || []).length >= 2) score++;
    if (/^\s*>\s+\S/m.test(trimmed)) score++;
    return score >= 2;
  };

  // ============ Cangjie 富文本编辑器：Markdown 智能粘贴 + 工具栏兜底转换 ============
  // 2026-12 实测确认：Cangjie 编辑态通过隐藏 textarea[data-cangjie-dockey="<k>"] 接收 paste，
  // 若 clipboardData 携带标准 text/html 会直接渲染为原生 heading/list/code/blockquote 块。
  const syntheticPasteEvents = new WeakSet();
  let lastPasteHadShift = false;

  document.addEventListener(
    "keydown",
    (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v") {
        lastPasteHadShift = e.shiftKey;
      }
    },
    true
  );

  const dispatchRichPaste = (textarea, html, plain) => {
    const dt = new DataTransfer();
    dt.setData("text/html", html);
    dt.setData("text/plain", plain);
    const synthetic = new ClipboardEvent("paste", {
      bubbles: true,
      cancelable: true,
      clipboardData: dt,
    });
    syntheticPasteEvents.add(synthetic);
    textarea.focus();
    textarea.dispatchEvent(synthetic);
  };

  const hasStructuredHtml = (html) => {
    if (!html) return false;
    return /<(h[1-6]|ul|ol|li|table|blockquote|pre|strong|b|em|code|a\s)/i.test(html);
  };

  document.addEventListener(
    "paste",
    (e) => {
      if (!isDevops || !getSettings().mdAutoPaste) return;
      if (syntheticPasteEvents.has(e)) return;
      const target = e.target;
      if (!(target instanceof HTMLTextAreaElement) || !target.hasAttribute("data-cangjie-dockey")) return;
      if (lastPasteHadShift) {
        lastPasteHadShift = false;
        return;
      }

      const cb = e.clipboardData;
      if (!cb) return;
      const existingHtml = cb.getData("text/html");
      if (hasStructuredHtml(existingHtml)) return;
      const plain = cb.getData("text/plain");
      if (!looksLikeMarkdown(plain)) return;

      const html = markdownToHtml(plain);
      if (!html) return;

      e.preventDefault();
      e.stopImmediatePropagation();
      dispatchRichPaste(target, html, plain);
      showToast("已将 Markdown 转为富文本（Cmd/Ctrl+Z 可撤销）");
    },
    true
  );

  // 从 Cangjie 内容节点按块提取多行文本
  const extractCangjieText = (editorRoot) => {
    const contentEl = editorRoot?.querySelector('[data-cangjie-content="true"]');
    if (!contentEl) return "";
    const blocks = [...contentEl.querySelectorAll('[data-cangjie-leaf-block="true"]')];
    if (!blocks.length) return (contentEl.textContent || "").trim();
    const lines = blocks.map((b) => {
      // 剔除 placeholder 节点文案与零宽字符
      const clone = b.cloneNode(true);
      clone.querySelectorAll('[data-testid="cangjie-placeholder"]').forEach((n) => n.remove());
      return (clone.textContent || "").replace(/[\u200B\uFEFF]/g, "");
    });
    // 去掉末尾多余空行
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.join("\n");
  };

  const findCangjieTextarea = (editorRoot) => {
    const editable = editorRoot?.querySelector("[data-cangjie-editable='true'][data-cangjie-key]");
    const docKey = editable?.getAttribute("data-cangjie-key");
    if (docKey) {
      const exact = document.querySelector(`textarea[data-cangjie-dockey="${docKey}"]`);
      if (exact) return exact;
    }
    return editorRoot?.querySelector("textarea[data-cangjie-dockey]") || document.querySelector("textarea[data-cangjie-dockey]");
  };

  // 全选 Cangjie 编辑器内容并替换为指定 HTML / 纯文本
  const replaceCangjieContent = (editorRoot, html, plain) => {
    const ta = findCangjieTextarea(editorRoot);
    if (!ta) {
      showToast("未找到活动编辑器输入焦点，请先点击编辑区");
      return false;
    }
    if (!html) return false;
    ta.focus();
    const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
    ta.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "a",
        code: "KeyA",
        keyCode: 65,
        which: 65,
        metaKey: isMac,
        ctrlKey: !isMac,
        bubbles: true,
        cancelable: true,
      })
    );
    requestAnimationFrame(() => {
      dispatchRichPaste(ta, html, plain);
    });
    return true;
  };

  const replaceCangjieWithMarkdown = (editorRoot, mdText) =>
    replaceCangjieContent(editorRoot, markdownToHtml(mdText), mdText);

  // 在 Cangjie 工具栏「Markdown」按钮左侧注入「MD→富文本」兜底按钮
  const injectMdConvertButtons = () => {
    if (!isDevops) return;
    document.querySelectorAll('.aone-editor .bi-toolbar .customToolbarIcon[title*="Markdown"]').forEach((mdToggle) => {
      if (mdToggle.parentElement?.querySelector(".yx-md-convert-btn")) return;
      const editorRoot = mdToggle.closest(".aone-editor");
      if (!editorRoot) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "yx-md-convert-btn J_doNotFoldDrawer";
      btn.textContent = "MD→富文本";
      btn.title = "将当前编辑区内的 Markdown 纯文本一键转换为原生富文本";
      btn.addEventListener("mousedown", (e) => {
        // 阻止点击按钮导致编辑器失焦丢失选区
        e.preventDefault();
      });
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const raw = extractCangjieText(editorRoot);
        if (!raw.trim()) {
          showToast("当前编辑区为空");
          return;
        }
        if (replaceCangjieWithMarkdown(editorRoot, raw)) {
          showToast("已将当前内容按 Markdown 转为富文本");
        }
      });
      mdToggle.parentElement.insertBefore(btn, mdToggle);
    });
  };

  // ============ Projex 需求/缺陷一键复制引用与 Git 分支名 ============
  const buildCleanWorkitemUrl = () => {
    const u = new URL(location.href);
    // 独立详情页：直接去掉全部多余 query/hash
    if (/\/projex\/(project\/[^/]+\/)?(req|bug|task)\/[a-f0-9]+/i.test(u.pathname)) {
      return `${u.origin}${u.pathname}`;
    }
    // 列表/迭代抽屉页：剥离无关追踪参数
    for (const k of ["spm", "scm", "from", "utm_source", "utm_medium"]) {
      u.searchParams.delete(k);
    }
    return u.toString();
  };

  const detectBranchPrefix = (idTitleBox) => {
    const path = location.pathname.toLowerCase();
    if (path.includes("/bug/")) return "fix";
    if (path.includes("/task/")) return "chore";
    if (path.includes("/req/")) return "feat";
    const titleWrap = idTitleBox.closest("[class*='workItemTitle--workitemTitle'], [class*='toolbar--']");
    const iconHtml = titleWrap?.querySelector(".workitemCategoryIconBox")?.innerHTML || "";
    if (/quexian|bug|defect/i.test(iconHtml)) return "fix";
    if (/renwu|task/i.test(iconHtml)) return "chore";
    return "feat";
  };

  const resolveWorkitemMeta = (idTitleBox) => {
    const id = idTitleBox.querySelector('[class*="workItemTitle--idBox"]')?.textContent?.trim() || "";
    const scope =
      idTitleBox.closest('[class*="workitemDetail"], [class*="drawer"], [class*="Drawer"], main') || document;
    const titleTA = scope.querySelector('textarea[placeholder*="标题"]');
    const title = (titleTA?.value || document.title || "").trim();
    const url = buildCleanWorkitemUrl();
    const prefix = detectBranchPrefix(idTitleBox);
    return { id, title, url, prefix };
  };

  const scanWorkitemCopyButtons = () => {
    if (!isDevops) return;
    const enabled = getSettings().workitemQuickCopy;
    if (!enabled) {
      document.querySelectorAll(".yx-copy-btn").forEach((el) => el.remove());
      return;
    }
    document.querySelectorAll('[class*="workItemTitle--IDTitleBox"]').forEach((box) => {
      if (box.querySelector(".yx-copy-btn")) return;
      const idEl = box.querySelector('[class*="workItemTitle--idBox"]');
      if (!idEl || !idEl.textContent?.trim()) return;

      const mdBtn = document.createElement("button");
      mdBtn.type = "button";
      mdBtn.className = "yx-copy-btn";
      mdBtn.textContent = "MD";
      mdBtn.title = "复制 Markdown 引用：[编号 标题](干净链接)";
      mdBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const { id, title, url } = resolveWorkitemMeta(box);
        const label = [id, title].filter(Boolean).join(" ");
        copyText(`[${label}](${url})`, " Markdown 引用");
      });

      const brBtn = document.createElement("button");
      brBtn.type = "button";
      brBtn.className = "yx-copy-btn";
      brBtn.textContent = "分支";
      brBtn.title = "复制 Git 分支名（按需求/缺陷自动匹配 feat/fix 前缀）";
      brBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const { id, prefix } = resolveWorkitemMeta(box);
        if (!id) return;
        const slug = id.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
        copyText(`${prefix}/${slug}`, `分支名 ${prefix}/${slug}`);
      });

      idEl.insertAdjacentElement("afterend", brBtn);
      idEl.insertAdjacentElement("afterend", mdBtn);
    });
  };

  // ============ 描述与评论防丢草稿箱 ============
  const DRAFT_PREFIX = "yx_draft_v1:";
  const DRAFT_TTL = 7 * 24 * 60 * 60 * 1000;
  const DRAFT_MAX = 30;
  const watchedEditors = new WeakSet();

  const cleanupOldDrafts = () => {
    try {
      const entries = [];
      const now = Date.now();
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(DRAFT_PREFIX)) continue;
        try {
          const v = JSON.parse(localStorage.getItem(k) || "{}");
          if (!v.ts || now - v.ts > DRAFT_TTL) {
            localStorage.removeItem(k);
          } else {
            entries.push({ k, ts: v.ts });
          }
        } catch {
          localStorage.removeItem(k);
        }
      }
      if (entries.length > DRAFT_MAX) {
        entries.sort((a, b) => a.ts - b.ts);
        entries.slice(0, entries.length - DRAFT_MAX).forEach((e) => localStorage.removeItem(e.k));
      }
    } catch {
      /* 忽略隐私模式 localStorage 异常 */
    }
  };

  const getDraftKey = (editorRoot) => {
    const scope = editorRoot.closest(".workitemComment") ? "comment" : "desc";
    const m = location.pathname.match(/\/(req|bug|task)\/([a-f0-9]+)/i);
    if (m) return `${DRAFT_PREFIX}${m[2]}:${scope}`;
    const idText = document.querySelector('[class*="workItemTitle--idBox"]')?.textContent?.trim();
    if (idText) return `${DRAFT_PREFIX}${idText}:${scope}`;
    return `${DRAFT_PREFIX}${location.pathname}:${scope}`;
  };

  const readDraft = (key) => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj?.text || Date.now() - (obj.ts || 0) > DRAFT_TTL) {
        localStorage.removeItem(key);
        return null;
      }
      return obj;
    } catch {
      return null;
    }
  };

  const writeDraft = (key, text) => {
    try {
      localStorage.setItem(key, JSON.stringify({ text, ts: Date.now() }));
    } catch {
      /* 忽略配额异常 */
    }
  };

  const removeDraft = (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  };

  const fmtAgo = (ts) => {
    const sec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
    if (sec < 60) return `${sec} 秒前`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min} 分钟前`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} 小时前`;
    return `${Math.floor(hr / 24)} 天前`;
  };

  const attachDraftGuard = (editorRoot) => {
    if (!getSettings().draftGuard || watchedEditors.has(editorRoot)) return;
    // 仅接管编辑态 Cangjie 编辑器（有工具栏）
    if (!editorRoot.querySelector(".bi-toolbar")) return;
    watchedEditors.add(editorRoot);

    const key = getDraftKey(editorRoot);
    const initialText = extractCangjieText(editorRoot).trim();

    // 若发现历史未提交草稿且与当前初始内容不同，弹出轻量恢复条
    const existing = readDraft(key);
    if (existing && existing.text.trim() && existing.text.trim() !== initialText) {
      if (!editorRoot.parentElement?.querySelector(".yx-draft-banner")) {
        const banner = document.createElement("div");
        banner.className = "yx-draft-banner";
        banner.innerHTML = `
          <span>发现未保存草稿（${fmtAgo(existing.ts)}，${existing.text.trim().length} 字）</span>
          <span class="yx-draft-actions">
            <button type="button" class="yx-draft-restore">恢复草稿</button>
            <button type="button" class="yx-draft-dismiss">忽略</button>
          </span>
        `;
        banner.querySelector(".yx-draft-restore").addEventListener("mousedown", (e) => {
          e.preventDefault();
        });
        banner.querySelector(".yx-draft-restore").addEventListener("click", () => {
          const content = existing.text;
          const ok = looksLikeMarkdown(content)
            ? replaceCangjieWithMarkdown(editorRoot, content)
            : replaceCangjieContent(
                editorRoot,
                content
                  .split("\n")
                  .map((l) => `<p>${escapeHtml(l) || "<br>"}</p>`)
                  .join(""),
                content
              );
          if (ok) {
            banner.remove();
            showToast("已恢复未保存草稿");
          }
        });
        banner.querySelector(".yx-draft-dismiss").addEventListener("click", () => {
          removeDraft(key);
          banner.remove();
        });
        editorRoot.parentElement?.insertBefore(banner, editorRoot);
      }
    }

    // 通过观测 Cangjie 渲染区变更防抖保存草稿（兼容隐藏 textarea 挂在 body 下的结构）
    let saveTimer = null;
    const scheduleSave = () => {
      if (!getSettings().draftGuard) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        if (!editorRoot.isConnected) return;
        const cur = extractCangjieText(editorRoot).trim();
        if (cur.length >= 6 && cur !== initialText) {
          writeDraft(key, cur);
        } else if (!cur) {
          removeDraft(key);
        }
      }, 1200);
    };

    const contentNode = editorRoot.querySelector('[data-cangjie-content="true"]');
    const contentObserver = new MutationObserver(() => {
      if (!editorRoot.isConnected) {
        contentObserver.disconnect();
        return;
      }
      scheduleSave();
    });
    if (contentNode) {
      contentObserver.observe(contentNode, { childList: true, subtree: true, characterData: true });
    }

    // 绑定同区域「提交」「保存」「取消」按钮，完成操作后清理草稿
    const actionWrap =
      editorRoot.closest(".workitemComment") ||
      editorRoot.closest(".workitemDetailEditor") ||
      editorRoot.closest('[class*="workitemEditor"], .next-dialog, .next-drawer') ||
      editorRoot.parentElement?.parentElement ||
      editorRoot.parentElement;
    if (actionWrap) {
      const onActionClick = (e) => {
        if (!editorRoot.isConnected) {
          actionWrap.removeEventListener("click", onActionClick, true);
          return;
        }
        const btn = e.target instanceof HTMLElement ? e.target.closest("button") : null;
        if (!btn) return;
        const label = (btn.textContent || "").replace(/\s+/g, "");
        if (/^(提交|保存|发布|取消|确定)$/.test(label)) {
          clearTimeout(saveTimer);
          contentObserver.disconnect();
          removeDraft(key);
          editorRoot.parentElement?.querySelector(".yx-draft-banner")?.remove();
        }
      };
      actionWrap.addEventListener("click", onActionClick, true);
    }
  };

  const scanDraftEditors = () => {
    if (!isDevops || !getSettings().draftGuard) return;
    document.querySelectorAll(".aone-editor").forEach((ed) => attachDraftGuard(ed));
  };

  // ============ 监测云效原生登录过期弹窗 ============
  let lastDialogProbeTs = 0;
  const scanExpiredDialogs = () => {
    if (!getSettings().autoKeepalive) return;
    if (Date.now() - lastDialogProbeTs < 15000) return;
    const dialogs = document.querySelectorAll(".next-dialog, .next-message");
    for (const d of dialogs) {
      const txt = d.textContent || "";
      if (/登录(状态)?已(过期|失效)|会话已(过期|失效)|请重新登录/.test(txt)) {
        lastDialogProbeTs = Date.now();
        ensureAlive({ force: true, reason: "expired_dialog" });
        break;
      }
    }
  };

  // ============ DOM 观测与启动生命周期 ============
  let domScanScheduled = false;
  const runDomScan = () => {
    domScanScheduled = false;
    injectToggle();
    injectMdConvertButtons();
    scanWorkitemCopyButtons();
    scanDraftEditors();
    scanExpiredDialogs();
  };

  const scheduleDomScan = () => {
    if (domScanScheduled) return;
    domScanScheduled = true;
    requestAnimationFrame(runDomScan);
  };

  const boot = () => {
    checkReturnRedirect();
    cleanupOldDrafts();
    refreshMenuCommands();
    runDomScan();

    const observer = new MutationObserver(scheduleDomScan);
    observer.observe(document.body, { childList: true, subtree: true });

    // 启动探活 + 5 分钟周期巡检 + 休眠/切回标签唤醒即检
    ensureAlive({ force: false, reason: "startup" });
    setInterval(() => ensureAlive({ force: false, reason: "tick" }), TICK_INTERVAL);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      if (!getSettings().autoKeepalive) return;
      const gap = Date.now() - GM_getValue("yxLastProbeOk", 0);
      if (authState.status === "expired" || gap >= VISIBILITY_MIN_GAP) {
        ensureAlive({ force: true, reason: "visibility" });
      }
    });
  };

  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot, { once: true });
})();
