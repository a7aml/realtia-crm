// One-command local setup: env files + dependencies for every app.
// Usage: npm run setup
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';

const ENV_FILES = [
  ['.env.example', '.env'],
  ['apps/api/.env.example', 'apps/api/.env'],
  ['apps/web/.env.example', 'apps/web/.env.local'],
];

const INSTALL_DIRS = ['.', 'apps/api', 'apps/web'];

function copyMissingEnvFiles() {
  for (const [example, target] of ENV_FILES) {
    if (existsSync(target)) {
      process.stdout.write(`kept    ${target}\n`);
      continue;
    }
    copyFileSync(example, target);
    process.stdout.write(`created ${target}\n`);
  }
}

function installDependencies() {
  for (const dir of INSTALL_DIRS) {
    process.stdout.write(`\ninstalling ${dir}\n`);
    execSync('npm install', { cwd: dir, stdio: 'inherit' });
  }
}

copyMissingEnvFiles();
installDependencies();
process.stdout.write('\nDone. Start services with: npm run services:up\n');
