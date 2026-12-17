import js from "@eslint/js";

export default [
  { ignores: ["node_modules/"] },
  js.configs.recommended,
  {
    files: ["**/*.user.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        // 浏览器全局（脚本实际用到的）
        window: "readonly",
        document: "readonly",
        location: "readonly",
        navigator: "readonly",
        localStorage: "readonly",
        matchMedia: "readonly",
        MutationObserver: "readonly",
        ClipboardEvent: "readonly",
        DataTransfer: "readonly",
        KeyboardEvent: "readonly",
        HTMLTextAreaElement: "readonly",
        HTMLElement: "readonly",
        URL: "readonly",
        fetch: "readonly",
        console: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        requestAnimationFrame: "readonly",
        // 油猴 API
        GM_getValue: "readonly",
        GM_setValue: "readonly",
        GM_registerMenuCommand: "readonly",
        GM_unregisterMenuCommand: "readonly",
        GM_addValueChangeListener: "readonly",
        GM_xmlhttpRequest: "readonly",
      },
    },
  },
  {
    files: ["scripts/**/*.mjs", "eslint.config.mjs", "commitlint.config.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { URL: "readonly", console: "readonly", process: "readonly" },
    },
  },
];
