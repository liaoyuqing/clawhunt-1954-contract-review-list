/** 测试替身：所有方法立即返回（不 sleep），便于配合假定时器精确计数。 */

import type {
  Capabilities,
  ContractFilters,
  ContractListResult,
  ContractsApi,
  ContractRow,
  ContractSummary,
  JobSnapshot,
  OrgMember,
  UploadResult,
} from '@/lib/types';

export interface FakeApiOptions {
  rows?: ContractRow[];
  summary?: Partial<ContractSummary>;
  capabilities?: string[];
  job?: (id: string) => JobSnapshot;
  upload?: (file: File) => UploadResult;
  members?: OrgMember[];
}

export interface FakeApiHandle {
  api: ContractsApi;
  jobCalls: () => number;
  uploadCalls: () => number;
  assignCalls: () => Array<{ id: string; assigneeId: string }>;
  listCalls: () => number;
}

export const FULL_CAPS = ['doc.contract.assign', 'doc.contract.claim', 'doc.contract.retry'];

export function makeRow(overrides: Partial<ContractRow> = {}): ContractRow {
  return {
    id: 'ct-test-1',
    file_name: '年度框架采购合同-2027.pdf',
    file_size: 1024 * 1024,
    uploader_name: '周敏',
    uploaded_at: '2026-11-28T08:00:00+08:00',
    status: 'reviewing',
    stage: 'extracting',
    progress: 45,
    red_fields: 3,
    total_fields: 88,
    assignee: { id: 'u-1024', name: '张岚' },
    assigned_at: '2026-11-28T08:30:00+08:00',
    job_id: 'job-test-1',
    blocking_count: 1,
    error_code: null,
    ...overrides,
  };
}

export function makeFakeApi(options: FakeApiOptions = {}): FakeApiHandle {
  const rows = options.rows ?? [makeRow()];
  const summary: ContractSummary = {
    pending: 0,
    reviewing: rows.filter((row) => row.status === 'reviewing').length,
    confirmed: 0,
    rejected: 0,
    failed: 0,
    ...options.summary,
  };
  let jobCalls = 0;
  let uploadCalls = 0;
  let listCalls = 0;
  const assignCalls: Array<{ id: string; assigneeId: string }> = [];

  const api: ContractsApi = {
    summary: async () => summary,
    list: async (_filters: ContractFilters): Promise<ContractListResult> => {
      listCalls += 1;
      return { items: rows, total: rows.length };
    },
    job: async (id: string): Promise<JobSnapshot> => {
      jobCalls += 1;
      return options.job
        ? options.job(id)
        : { status: 'reviewing', stage: 'extracting', progress: 60 };
    },
    capabilities: async (): Promise<Capabilities> => ({ codes: options.capabilities ?? FULL_CAPS }),
    members: async (): Promise<OrgMember[]> =>
      options.members ?? [{ id: 'u-1025', name: '王屹', has_contract_perm: true }],
    assign: async (id: string, assigneeId: string) => {
      assignCalls.push({ id, assigneeId });
    },
    claim: async () => undefined,
    retry: async () => undefined,
    download: async () => ({ url: '/api/doc/contracts/demo/file' }),
    upload: async (file: File): Promise<UploadResult> => {
      uploadCalls += 1;
      return options.upload ? options.upload(file) : { ok: true, status: 201, id: 'ct-new' };
    },
  };

  return {
    api,
    jobCalls: () => jobCalls,
    uploadCalls: () => uploadCalls,
    assignCalls: () => assignCalls,
    listCalls: () => listCalls,
  };
}
