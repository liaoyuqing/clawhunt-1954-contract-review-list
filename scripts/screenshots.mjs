/**
 * Playwright 截图：打开构建产物 dist，逐状态截屏到 docs/screenshots/。
 * 七张必交（五个 Tab + 上传 415 + 上传 409），另附无分派权限与轮询停止两张补充证据。
 * 时间用 ?now=<ISO> 固定，保证 SLA 三档的可复现；?poll_interval=20 只用于演示轮询上限，默认 5000ms。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createStaticServer, listen } from './static-server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..');
const distDir = path.join(projectRoot, 'dist');
const outDir = path.join(projectRoot, 'docs', 'screenshots');
const PORT = 4190;
const BASE = 'http://127.0.0.1:' + PORT;
const LIST = '/doc/contracts';
const NOW = '2026-11-28T10:00:00+08:00';

function ensureDist() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('dist/index.html 不存在，请先运行 npm run build');
  }
  fs.mkdirSync(outDir, { recursive: true });
}

async function settle(page, ms = 600) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(ms);
}

async function main() {
  ensureDist();
  const server = createStaticServer(distDir);
  await listen(server, PORT);

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
    locale: 'zh-CN',
  });
  const page = await context.newPage();
  const shots = [];

  async function shot(name, note) {
    await page.screenshot({ path: path.join(outDir, name), fullPage: true });
    shots.push({ name, note });
  }

  const TABS = [
    ['pending', '待核对'],
    ['reviewing', '核对中'],
    ['confirmed', '已确认'],
    ['rejected', '已驳回'],
    ['failed', '识别失败'],
  ];

  try {
    let index = 1;
    for (const [value, label] of TABS) {
      await page.goto(BASE + LIST + '?tab=' + value + '&now=' + encodeURIComponent(NOW), {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForSelector('[data-testid="tab-badge-' + value + '"]');
      await page.waitForSelector('[data-testid="contract-table"]');
      await settle(page);
      const badge = (await page.textContent('[data-testid="tab-badge-' + value + '"]'))?.trim();
      const rows = await page.locator('.t-table__body tr').count();
      const file = String(index).padStart(2, '0') + '-tab-' + value + '.png';
      await shot(file, label + ' Tab：角标 ' + badge + ' 条，表格 ' + rows + ' 行');
      index += 1;
    }

    // 上传 415：扩展名是 pdf，但文件真实内容类型不是 PDF（服务端嗅探判 415）。
    await page.goto(BASE + LIST + '?tab=pending&now=' + encodeURIComponent(NOW), {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('[data-testid="open-upload"]');
    await page.click('[data-testid="open-upload"]');
    await page.waitForSelector('[data-testid="upload-input"]', { state: 'attached' });
    await page.setInputFiles('[data-testid="upload-input"]', [
      { name: '合同扫描件-错误格式.pdf', mimeType: 'image/gif', buffer: Buffer.from('GIF89a demo payload') },
    ]);
    await page.waitForSelector('[data-testid^="upload-error-"]', { timeout: 20000 });
    await settle(page, 800);
    await shot('06-upload-415.png', '上传 415：错误条文案「不支持的文件格式，仅支持 PDF、Word、JPG、PNG」');

    // 上传 409：文件名与列表中已有记录同名。
    await page.goto(BASE + LIST + '?tab=pending&now=' + encodeURIComponent(NOW), {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('[data-testid="open-upload"]');
    await page.click('[data-testid="open-upload"]');
    await page.waitForSelector('[data-testid="upload-input"]', { state: 'attached' });
    await page.setInputFiles('[data-testid="upload-input"]', [
      { name: '场地租赁合同-A座-2027年度.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 demo') },
    ]);
    await page.waitForSelector('[data-testid^="upload-error-"]', { timeout: 20000 });
    await settle(page, 800);
    await shot('07-upload-409.png', '上传 409：错误条文案「同名文件已存在，如需重新识别请先在列表中删除旧记录」');

    // 补充证据一：无分派权限时不渲染「分派」按钮。
    await page.goto(BASE + LIST + '?tab=reviewing&caps=noassign&now=' + encodeURIComponent(NOW), {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('[data-testid="contract-table"]');
    await settle(page);
    const assignButtons = await page.getByRole('button', { name: '分派', exact: true }).count();
    await shot(
      '08-no-assign-permission.png',
      '无 doc.contract.assign 权限：操作列只有开始核对 / 领取 / 下载原件，分派按钮数量 ' + assignButtons,
    );

    // 补充证据二：真实 5 秒 × 60 轮 = 300 秒后停止并出现刷新提示（这一张要等满 5 分钟）。
    await page.goto(BASE + LIST + '?tab=reviewing&now=' + encodeURIComponent(NOW), {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('[data-testid="poll-stop-notice"]', { timeout: 340000 });
    await settle(page, 500);
    const notice = (await page.textContent('[data-testid="poll-stop-notice"]'))?.trim();
    await shot('09-poll-stopped.png', '轮询停止提示：' + notice);

    fs.writeFileSync(
      path.join(outDir, 'index.json'),
      JSON.stringify({ generatedAt: new Date().toISOString(), basePath: LIST, shots }, null, 2),
    );

    console.log('截图完成 ' + shots.length + ' 张：');
    shots.forEach((item) => console.log('  ' + item.name + ' — ' + item.note));
  } finally {
    await context.close();
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
