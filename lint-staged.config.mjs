// Runs each app's own Prettier and ESLint on staged files (from inside the app,
// so each app's config and versions are used).
const quote = (files) => files.map((file) => `"${file}"`).join(' ');

const forApp = (app) => (files) => [
  `npm exec --prefix ${app} -- prettier --write ${quote(files)}`,
  `npm exec --prefix ${app} -- eslint --fix --max-warnings=0 ${quote(files)}`,
];

export default {
  'apps/api/**/*.ts': forApp('apps/api'),
  'apps/web/**/*.{ts,tsx,mjs}': forApp('apps/web'),
  'apps/web/**/*.{css,json,md}': (files) =>
    `npm exec --prefix apps/web -- prettier --write ${quote(files)}`,
};
