// Tasks run from this directory, so this app's Prettier and ESLint are used.
const lintStagedConfig = {
  "*.{ts,tsx,mjs}": ["prettier --write", "eslint --fix --max-warnings=0"],
  "*.{css,json,md}": "prettier --write",
};

export default lintStagedConfig;
