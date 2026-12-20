// Writes the assistant's tool schemas to apps/ai/evals/tools.json, so the
// AI service's evals use exactly what the API sends (ADR 0011).
// Usage (from apps/api): npm run assistant:tools        writes the file
//                        npm run assistant:tools -- --check  fails if stale
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { exit, stderr, stdout } from 'node:process';
import { toolDefinitions } from '../src/modules/assistant/tools/tool-list.js';

const TARGET = join(import.meta.dirname, '../../ai/evals/tools.json');

const expected = `${JSON.stringify(toolDefinitions(), null, 2)}\n`;

if (process.argv.includes('--check')) {
  const current = readFileSync(TARGET, 'utf-8').replace(/\r\n/g, '\n');
  if (current !== expected) {
    stderr.write(
      'apps/ai/evals/tools.json is out of date. Run: npm run assistant:tools\n',
    );
    exit(1);
  }
  stdout.write('apps/ai/evals/tools.json is up to date.\n');
} else {
  writeFileSync(TARGET, expected);
  stdout.write(
    `Wrote ${toolDefinitions().length} tools to apps/ai/evals/tools.json
`,
  );
}
