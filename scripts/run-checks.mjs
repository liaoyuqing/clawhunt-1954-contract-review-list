/**
 * 一键复核脚本：依次跑 typecheck / 测试 / 构建 / 截图，并把原始输出写成日志，
 * 结果落到 docs/checks/。CI 与本机复跑命令相同。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..');
const outDir = path.join(projectRoot, 'docs', 'checks');

fs.mkdirSync(outDir, { recursive: true });

const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const steps = [
  { name: 'typecheck', command: NPM, args: ['run', 'typecheck'], log: 'typecheck.log' },
  { name: 'test', command: NPM, args: ['test', '--', '--reporter=verbose'], log: 'vitest.log' },
  { name: 'build', command: NPM, args: ['run', 'build'], log: 'build.log' },
  { name: 'screenshots', command: 'node', args: ['scripts/screenshots.mjs'], log: 'screenshots.log' },
];

const results = [];

for (const step of steps) {
  console.log('[check] ' + step.name + ' ...');
  const started = Date.now();
  const run = spawnSync(step.command, step.args, {
    cwd: projectRoot,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = (run.stdout ?? '') + (run.stderr ?? '');
  fs.writeFileSync(path.join(outDir, step.log), output);
  const exitCode = typeof run.status === 'number' ? run.status : 1;
  results.push({ step: step.name, exitCode, ms: Date.now() - started, log: 'docs/checks/' + step.log });
  console.log('[check] ' + step.name + ' exit=' + exitCode);
}

fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify({ results }, null, 2));
const failed = results.filter((item) => item.exitCode !== 0);
console.log(JSON.stringify({ results }, null, 2));
process.exit(failed.length === 0 ? 0 : 1);
