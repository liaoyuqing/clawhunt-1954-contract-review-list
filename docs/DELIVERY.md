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

`npm install` 预期输出：`added 260 packages in 1m`（本次实测）。`npm run build` 预期输出：`✓ built in 27.56s`，产物 dist/index.html 0.41 kB、dist/assets/index-*.css 240.73 kB、dist/assets/index-*.js 851.26 kB（gzip 259.45 kB），dist 目录合计 1.1 MB。启动预览服务后访问构建产物：根路径会重定向到 `/doc/contracts`。

预览时可用查询参数切换演示状态：`?tab=pending` 直接打开指定 Tab；`?caps=noassign` 以无分派权限的 mock 用户渲染；`?now=2026-11-28T10:00:00+08:00` 固定时钟（截图即用此值）。

### 复跑验证

```bash
npm run typecheck              # tsc --noEmit
npm test                       # vitest run
node scripts/screenshots.mjs   # 重出 docs/screenshots 下 9 张截图
npm run checks                 # 四步串跑，原始输出写 docs/checks/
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
| pages/doc/contracts/ListPage.tsx、五个 Tab + 角标 | src/pages/doc/contracts/index.tsx + TABS 常量 + summary 接口 | tests/list.test.tsx、01–05 截图 |
| components/contracts 下的 TabBar / FilterBar / ContractTable / SlaTag / UploadDialog / AssignDialog | src/components/ 下同名组件（FilterBar.tsx、ContractTable.tsx、SlaTag.tsx、UploadDialog.tsx、AssignDialog.tsx；Tab 与角标由 TDesign Tabs 直接渲染） | 上述组件文件与 08 截图 |
| services/contracts.ts、hooks/useJobPolling.ts、hooks/useUploadQueue.ts、lib/sla.ts、lib/types.ts、mocks/contracts.ts | src/services/contracts.ts、src/hooks/useJobPolling.ts、src/hooks/useUploadQueue.ts、src/lib/{sla,types,errors,stages,format,clock}.ts、src/mocks/{fixtures,api}.ts | tests/polling.test.tsx、tests/sla.test.ts |
| tests/list.test.tsx、tests/polling.test.ts、tests/upload.test.tsx | tests/list.test.tsx、tests/polling.test.tsx、tests/upload.test.tsx，另加 tests/permission.test.tsx、tests/sla.test.ts | docs/checks/vitest.log |
| 七张截图（五 Tab + 415 + 409）存 docs/screenshots 并在 README 内嵌 | 九张（七张必交 + 无权限、轮询停止两张补充），README 逐张内嵌 | docs/screenshots/、README.md |
| README 写接口契约、轮询停止语义、SLA 阈值、错误码映射、复跑命令 | README.md 五节齐备 | README.md |
| 上传并发 3、逐个进度、错误可单条重试、关闭弹窗二次确认 | src/hooks/useUploadQueue.ts（UPLOAD_CONCURRENCY = 3）、UploadDialog 的确认弹窗 | tests/upload.test.tsx、README |

与提案的两处差异：① 提案里的测试文件名与实际落地略有出入（polling 用例是 .tsx 而非 .ts，因为要挂载组件），覆盖内容与提案一致；② 提案写「行内提示」，实际把停止提示做成表格上方的整条提示条并带刷新按钮，原因是多行同时停轮询时逐行提示会重复 5 次同一句话，提示条更贴合「提示手动刷新」这一动作。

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
