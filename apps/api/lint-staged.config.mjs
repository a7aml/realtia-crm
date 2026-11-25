// Tasks run from this directory, so this app's Prettier and ESLint are used.
export default {
  '*.ts': ['prettier --write', 'eslint --fix --max-warnings=0'],
};
