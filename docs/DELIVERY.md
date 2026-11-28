# 合同核对任务列表页 /doc/contracts 交付说明

仓库（public，匿名可读，默认分支 main）：https://github.com/liaoyuqing/clawhunt-1954-contract-review-list

本单交付 React 18 + TypeScript + TDesign 的工作台页面 /doc/contracts：五个 Tab 与数量角标、筛选栏、九列表格与 SLA 三档、识别进度轮询（5 秒一轮、60 轮上限）、上传队列（并发 3、逐个进度与错误文案）、行操作与分派权限。全部接口按 DOC-003 / DOC-008 / DOC-024 的结构用 mock 提供，前端独立可跑。

## Contract ① 依赖与运行环境

### 依赖什么

- Node.js 20 及以上（实测 26.13.1）、npm 10 及以上（实测 11.20.0）。
- 运行时依赖：react 18.3.1、react-dom 18.3.1、react-router-dom 6.30.x、tdesign-react 1.19.0、tdesign-icons-react、dayjs。
- 测试与构建：vitest 2.1.9 + @testing-library/react 16.3.3 + jsdom 25.0.1、typescript 5.9.3、vite 5.4.21、playwright 1.65.1（只用于截图脚本）。

### 不需要什么

- 不需要后端服务、数据库、Redis 或任何云资源：列表、角标、进度轮询、分派、领取、重试、上传全部由 src/mocks/api.ts 在浏览器内存里实现。
- 不需要任何凭证、密钥或账号。仓库内没有硬编码凭证，配置与机密一律从环境变量读取（本单实际不需要任何环境变量）。
- 不引入向境外发送数据的第三方统计或字体 SDK。

### 怎么跑起来

```bash
npm install
npm run build
npm run preview
```

`npm install` 正常结束时最后一行是 `added N packages in …`（本次实测 1 分钟内装完、无 peer 冲突、退出码 0）。`npm run build` 预期输出 `✓ built in 27.56s`、退出码 0；产物为 dist/index.html 0.41 kB、dist/assets/index-*.css 240.73 kB、dist/assets/index-*.js 851.26 kB（gzip 259.45 kB），dist 目录合计 1.1 MB（`du -sh dist`）。启动预览服务后访问构建产物：根路径会重定向到 `/doc/contracts`。

### 截图脚本（仓库内文件，非外部工具）

九张交付截图由仓库自带的两个脚本生成，都在 `scripts/` 目录里，随仓库一起交付，不是需要另行获取的外部程序：

- `scripts/static-server.mjs`：用 Node 内置 http 模块把 dist 目录当静态站点提供，单页应用回退到 index.html，只用内置模块、不额外装包。
- `scripts/screenshots.mjs`：启动上面的静态服务并把端口绑到本机回环地址的 4190 端口（只在本进程内使用，不对外暴露），用 Playwright 无头浏览器按 1440×1000 视口、2 倍像素密度逐个状态截屏，写入 docs/screenshots/，并把每张图的说明写进 docs/screenshots/index.json；退出前统一关闭浏览器与静态服务。

跑之前需要一次性的浏览器准备（Playwright 的浏览器二进制不在 npm 包里，由官方安装器下载）：

```bash
npx playwright install chromium
node scripts/screenshots.mjs
```

playwright 已列在 devDependencies（1.65.1），`npx playwright install chromium` 只下载 Chromium 本体。脚本会先检查 dist/index.html 是否存在，不存在直接报错提示先跑 `npm run build`，不会静默产出空图。九张图里前七张是验收要的那七张（五个 Tab + 415 + 409），后两张是无分派权限与轮询停止的补充证据；轮询停止那张要等满 5 秒 × 60 轮 = 300 秒，所以整条截图流程约 6 分钟，这也是 `npm run checks` 整体耗时的主要来源。

预览时可用查询参数切换演示状态：`?tab=pending` 直接打开指定 Tab；`?caps=noassign` 以无分派权限的 mock 用户渲染；`?now=2026-11-28T10:00:00+08:00` 固定时钟（截图即用此值）。

### 复跑验证

```bash
npm run typecheck                      # tsc --noEmit
npm test                               # vitest run
npx playwright install chromium         # 仅首次：下载截图用的浏览器
node scripts/screenshots.mjs           # 重出 docs/screenshots 下 9 张截图
npm run checks                         # 四步串跑，原始输出写 docs/checks/
```

## Contract ② 逐条复现步骤

### AC1：5 个 Tab 各有截图，数量角标与 mock 数据一致

① 启动预览服务后访问构建产物的 `/doc/contracts`（或带 `?tab=` 参数）。
② 看顶部五个 Tab 的角标数字，再点开每个 Tab 看表格行数。
③ 应看到：待核对 9、核对中 6、已确认 5、已驳回 3、识别失败 3，合计 26 条，与 src/mocks/fixtures.ts 里 26 条虚构合同一一对应；角标来自 `GET /api/doc/contracts/summary`，页面的角标与表格同源（mock 的 summary 就是同一份行数据的统计）。
④ 证据：docs/screenshots/01-tab-pending.png（角标 9、表格 9 行）、02-tab-reviewing.png（6 / 6）、03-tab-confirmed.png（5 / 5）、04-tab-rejected.png（3 / 3）、05-tab-failed.png（3 / 3）；自动化校验在 tests/list.test.tsx（4 个用例，逐个比对五个角标与统计值）。

### AC2：轮询 60 次后停止请求并出现刷新提示（假定时器的组件测试）

① 打开 `/doc/contracts?tab=reviewing`，该 Tab 下 5 行带 job_id 的处理中任务会参与轮询。
② 等待或在测试里推进假定时器：5 秒触发第 1 次 `GET /api/doc/contracts/{id}/job`，第 60 次落在 300000ms。
③ 应看到：达到 60 轮后不再发出任何请求，表格上方出现「仍在处理中，请稍后手动刷新（已轮询 60 次）」与「刷新」按钮；点击刷新计数归零并重新开始。
④ 证据：tests/polling.test.tsx（6 个用例，`vi.useFakeTimers()`）——4999ms 时请求数为 0、5000ms 时为 1；推进 300000ms 后为 60；再推进 5 个周期仍为 60；停止提示与刷新按钮出现；点击刷新后计数归零并重新请求；行进入终态后从轮询集合移除；没有 job_id 的行不参与轮询。界面证据 docs/screenshots/09-poll-stopped.png（真实 5 秒 × 60 轮等满 300 秒后截取）。

### AC3：上传 415 与 409 时分别显示对应错误文案（截图）

① 打开 `/doc/contracts?tab=pending`，点右上角「上传合同」。
② 选一个扩展名是 .pdf 但内容类型不是 PDF 的文件（服务端嗅探判 415）；再选一个与列表内已有记录同名的文件（判 409）。
③ 应看到逐字文案：415 →「不支持的文件格式，仅支持 PDF、Word、JPG、PNG」；409 →「同名文件已存在，如需重新识别请先在列表中删除旧记录」；另 413 →「文件超过 50MB，请压缩或拆分后重试」。失败条带「重试」按钮，一个文件失败不打断其余文件。
④ 证据：docs/screenshots/06-upload-415.png、07-upload-409.png；tests/upload.test.tsx（6 个用例，逐字比对三处文案，并校验本地校验先拦、失败不打断其余）。文案唯一来源是 src/lib/errors.ts 的 UPLOAD_ERROR_TEXT。

### AC4：无分派权限的 mock 用户看不到分派按钮（组件测试校验）

① 以 `?caps=noassign` 打开构建产物的 `/doc/contracts?tab=reviewing`（该 mock 用户只有 claim / retry 两个能力码，没有 `doc.contract.assign`）。
② 看操作列。
③ 应看到：分派按钮**不渲染**（不是禁用态），操作列只剩「开始核对」「下载原件」；换成有 `doc.contract.assign` 的 mock 用户后分派按钮出现且能打开分派弹窗。
④ 证据：dist 页面截图 08-no-assign-permission.png（分派按钮数量 0）；tests/permission.test.tsx（3 个用例，无权限时按名查「分派」按钮结果为 null，有权限时非 null 并可打开弹窗）。

### 提案承诺与 AC 的对照

| 提案承诺 | 实际产物 | 证据 |
| --- | --- | --- |
| 列表页 + 五 Tab 角标 | src/pages/doc/contracts/index.tsx + TABS + summary 接口 | tests/list.test.tsx、01–05 截图 |
| FilterBar / ContractTable / SlaTag / UploadDialog / AssignDialog | src/components/ 下同名组件（Tab 由 TDesign Tabs 直接渲染） | 组件文件与 08 截图 |
| services/contracts.ts、hooks、lib/sla.ts、lib/types.ts、mocks | src/services、src/hooks、src/lib/{sla,types,errors,stages,format,clock}.ts、src/mocks/{fixtures,api}.ts | tests/polling.test.tsx、tests/sla.test.ts |
| tests 三组 | 五个测试文件（原三组 + 权限、SLA 两组） | docs/checks/vitest.log |
| 七张截图存 docs/screenshots 并在 README 内嵌 | 九张（七张必交 + 无权限、轮询停止） | docs/screenshots/、README.md |
| README 写接口契约、轮询停止语义、SLA 阈值、错误码映射、复跑命令 | 五节齐备 | README.md |

两处差异：① 提案写 polling 用例为 .ts，实际是 .tsx（要挂载组件），覆盖内容一致；② 提案写「行内提示」，实际做成表格上方的整条提示条 + 刷新按钮，因为多行同时停轮询时逐行提示会重复同一句话，提示条更贴合「提示手动刷新」这一动作。
## 关键实现片段（可直接对照仓库源码）

**筛选栏四件套**（src/components/FilterBar.tsx）：上传时间范围走 DateRangePicker 的 `[from,to]`；处理人下拉三个取值 `all / me / unassigned`（「我的」「未分派」是伪选项，落到接口的 `assignee=me|unassigned`）；仅看有阻断问题是一个 Switch，落到 `has_blocking=true`；关键词是 Input 加 300ms 防抖：

```tsx
const handleKeyword = (next: string) => {
  setKeyword(next);
  window.clearTimeout(timerRef.current);
  timerRef.current = window.setTimeout(() => {
    onChange({ q: next, page: 1 });   // 任一筛选变化都回到第 1 页
  }, 300);
};
```

关键词在 mock 侧同时匹配文件名与上传人（src/mocks/api.ts 的 matches()），上传时间范围按 uploaded_at 比较、处理人为 me 时比对当前登录人 id、为 unassigned 时只留 assignee 为空的记录。


**轮询上限**（src/hooks/useJobPolling.ts）：单 interval 汇总多行，轮次计数而不是请求数，第 60 轮 `stop()` 里 `clearInterval` 并把 `stopped` 置真：

```ts
export const POLL_INTERVAL_MS = 5000;
export const POLL_MAX_ROUNDS = 60;
export const POLL_STOPPED_TEXT = '仍在处理中，请稍后手动刷新';

const tick = async () => {
  if (document.hidden) return;                    // 页面不可见：不发请求、不计轮次
  if (roundsRef.current >= maxRounds) return;
  const batch = aliveRef.current.slice();
  const results = await Promise.all(batch.map((id) =>
    api.job(id, controller.signal).then((s) => ({ id, snapshot: s })).catch(() => null)));
  aliveRef.current = aliveRef.current.filter((id) => {
    const entry = results.find((item) => item && item.id === id);
    return !entry || !isTerminal(entry.snapshot.status);   // 终态移出轮询集合
  });
  roundsRef.current += 1;
  if (aliveRef.current.length === 0 || roundsRef.current >= maxRounds) stop();
};
timer = window.setInterval(() => { void tick(); }, intervalMs);
```

**分派按钮按权限不渲染**（src/components/ContractTable.tsx 的操作列）：`canAssign` 由 `GET /api/me/capabilities` 的 codes 是否含 `doc.contract.assign` 决定，为假时整段 JSX 不进入渲染树（不是 disabled）：

```tsx
{canAssign && canReview ? (
  <Button variant="text" size="small" onClick={() => props.onAssign(data)}>分派</Button>
) : null}
{canClaim && live.status === 'pending' ? (
  <Button variant="text" size="small" onClick={() => props.onClaim(data)}>领取</Button>
) : null}
{live.status === 'failed' && canRetry ? (      // 重试只在识别失败的行出现
  <Button variant="text" size="small" onClick={() => props.onRetry(data)}>重试</Button>
) : null}
<Button variant="text" size="small" onClick={() => props.onDownload(data)}>下载原件</Button>
```

重试的行为是 `POST /api/doc/contracts/{id}/retry` 把该行改回 `reviewing / stage=queued / progress=0 / error_code=null` 并补上 job_id，列表随即重新拉取、该行重新进入轮询集合；领取则是把处理人改成当前登录人、状态从待核对转核对中。

**错误码唯一映射**（src/lib/errors.ts）：

```ts
export const UPLOAD_ERROR_TEXT = {
  413: '文件超过 50MB，请压缩或拆分后重试',
  415: '不支持的文件格式，仅支持 PDF、Word、JPG、PNG',
  409: '同名文件已存在，如需重新识别请先在列表中删除旧记录',
} as const;
```
## 测试代码（节选，全文见仓库 tests/）

**AC2 的假定时器用例**（tests/polling.test.tsx，`advance` 是 `act` 包住的 `vi.advanceTimersByTimeAsync`）：

```tsx
it('第 60 次在 300000ms 触发，继续推进到第 65 次后请求数仍为 60', async () => {
  const handle = makeFakeApi();
  renderContractsPage({ api: handle.api });
  await flush();
  await advance(POLL_INTERVAL_MS * POLL_MAX_ROUNDS);   // 5000 * 60
  expect(handle.jobCalls()).toBe(POLL_MAX_ROUNDS);
  await advance(POLL_INTERVAL_MS * 5);
  expect(handle.jobCalls()).toBe(POLL_MAX_ROUNDS);
});
```

**AC4 的权限用例**（tests/permission.test.tsx）：

```tsx
const handle = makeFakeApi({
  rows: [makeRow({ id: 'ct-noperm', status: 'reviewing' })],
  capabilities: ['doc.contract.claim', 'doc.contract.retry'],   // 没有 doc.contract.assign
});
renderContractsPage({ api: handle.api });
await screen.findByTestId('contract-table');
expect(screen.queryByRole('button', { name: '分派' })).toBeNull();
expect(screen.getByRole('button', { name: '开始核对' })).toBeInTheDocument();
```

AC3 与 AC1 的用例结构相同：AC3 用 `makeFakeApi({ upload: () => ({ ok: false, status: 415 }) })` 让替身返回错误码，再对错误条文本做逐字比对；AC1 逐个读取五个角标文本与 mock 统计值比对，并校验五个角标之和等于 26 条 mock 行数。
## Contract ③ 实测数字

| 项目 | 实测值 | 来源 |
| --- | --- | --- |
| 测试文件数 | 5 | docs/checks/vitest.log（`Test Files  5 passed (5)`） |
| 测试用例数 | 28，全部通过（28 passed） | docs/checks/vitest.log（`Tests  28 passed (28)`） |
| tsc --noEmit | 退出码 0，无输出 | docs/checks/typecheck.log（`EXIT=0`） |
| vite build | 退出码 0，28 秒，产物 1.1 MB | docs/checks/build.log（`✓ built in 27.56s`、`EXIT=0`） |
| 截图张数 | 9 张 PNG | docs/screenshots/、docs/checks/screenshots.log |
| mock 数据量 | 26 条合同，五个 Tab 分别 9 / 6 / 5 / 3 / 3 | src/mocks/fixtures.ts、01–05 截图 |
| 轮询参数 | 间隔 5000ms、上限 60 轮（300000ms） | src/hooks/useJobPolling.ts 的 POLL_INTERVAL_MS / POLL_MAX_ROUNDS |
| 上传并发 | 3 | src/hooks/useUploadQueue.ts 的 UPLOAD_CONCURRENCY |

复跑方式：`npm test`（或 `npm run checks` 一次跑完 typecheck + test + build + 截图）。日志文件都在 docs/checks 下，逐条对应上表。

## 附：数据与保密

仓库内所有合同名、人名、机构名均为虚构测试数据，不含任何真实企业或个人身份信息，交付物中不出现客户名称。配置与机密只从环境变量读取；仓库内没有硬编码凭证。
