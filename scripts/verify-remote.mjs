import { execFileSync } from 'node:child_process';

const token = /password=(\S+)/.exec(
  execFileSync('git', ['credential', 'fill'], {
    cwd: 'E:/AI接单/Clawhunt-4/delivery/work/1954',
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
  }),
)[1];

const headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'clawhunt-1954' };
const repo = await (await fetch('https://api.github.com/repos/liaoyuqing/clawhunt-1954-contract-review-list', { headers })).json();
const tree = await (
  await fetch(
    'https://api.github.com/repos/liaoyuqing/clawhunt-1954-contract-review-list/git/trees/main?recursive=1',
    { headers },
  )
).json();
const blobs = Array.isArray(tree.tree) ? tree.tree.filter((item) => item.type === 'blob') : [];

// 匿名读取：raw 直链逐个探一次（不带任何凭证）。
const probes = [
  'README.md',
  'package.json',
  'src/pages/doc/contracts/index.tsx',
  'tests/polling.test.tsx',
  'docs/checks/vitest.log',
  'docs/DELIVERY.md',
  'docs/screenshots/01-tab-pending.png',
  'docs/screenshots/06-upload-415.png',
  'docs/screenshots/07-upload-409.png',
];

const results = [];
for (const filePath of probes) {
  const url = 'https://raw.githubusercontent.com/liaoyuqing/clawhunt-1954-contract-review-list/main/' + filePath;
  const res = await fetch(url, { method: 'GET' });
  results.push({ filePath, status: res.status, bytes: (await res.arrayBuffer()).byteLength });
}

console.log(JSON.stringify({
  private: repo.private,
  default_branch: repo.default_branch,
  pushed_at: repo.pushed_at,
  head: repo.default_branch,
  blobCount: blobs.length,
  probes: results,
}, null, 2));
