export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      2,
      "always",
      [
        "dark",
        "keepalive",
        "toggle",
        "editor",
        "projex",
        "panel",
        "meta",
        "repo",
        "deps",
        "ci",
        "docs",
      ],
    ],
  },
};
