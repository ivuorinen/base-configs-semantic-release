import configEslint from "eslint-config-eslint";
import globals from "globals";

// The rules of @ivuorinen/eslint-config, kept here instead of depending on it:
// that package releases with this one, so the two would depend on each other.
export default [
  { ignores: ["coverage/"] },
  ...configEslint,
  {
    languageOptions: { globals: globals.node },
    linterOptions: { reportUnusedDisableDirectives: "warn" },
    rules: {
      curly: "off",
      "func-style": ["error", "declaration", { allowArrowFunctions: true }],
      "no-unexpected-multiline": "off",
    },
  },
];
