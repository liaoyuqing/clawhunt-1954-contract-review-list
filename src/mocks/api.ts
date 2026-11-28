/**
 * 内存版接口实现：列表、角标、分派、领取、重试、下载、上传全部在浏览器内完成，
 * 不需要后端与任何凭证。上传的错误码按文件内容类型（服务端嗅探）与同名冲突触发。
 */

import { MOCK_MEMBERS, MOCK_ROWS, ERROR_CODE_TEXT, summarize } from './fixtures';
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

export interface MockApiOptions {
  /** 当前登录人的能力码；为空时按无分派权限处理。 */
  capabilityCodes?: string[];
  currentUser?: { id: string; name: string };
  /** 上传每个文件耗费的毫秒数，测试里可调小。 */
  uploadStepMs?: number;
  /** 轮询接口的耗时，用于展示「处理中」的多次轮询。 */
  jobStepPercent?: number;
}

const SNIFFED_TYPES: Record<string, string[]> = {
  pdf: ['application/pdf'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  jpg: ['image/jpeg'],
  png: ['image/png'],
};

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index < 0 ? '' : name.slice(index + 1).toLowerCase();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function createMockApi(options: MockApiOptions = {}): ContractsApi {
  const rows: ContractRow[] = MOCK_ROWS.map((row) => ({ ...row }));
  const capabilityCodes = options.capabilityCodes ?? [
    'doc.contract.assign',
    'doc.contract.claim',
    'doc.contract.retry',
  ];
  const currentUser = options.currentUser ?? { id: 'u-1024', name: '张岚' };
  const uploadStepMs = options.uploadStepMs ?? 90;
  const jobStepPercent = options.jobStepPercent ?? 15;
  const jobTicks = new Map<string, number>();

  function matches(row: ContractRow, filters: ContractFilters): boolean {
    if (row.status !== filters.tab) return false;
    if (filters.assignee === 'me' && row.assignee?.id !== currentUser.id) return false;
    if (filters.assignee === 'unassigned' && row.assignee !== null) return false;
    if (filters.has_blocking && row.blocking_count <= 0) return false;
    if (filters.from && Date.parse(row.uploaded_at) < Date.parse(filters.from)) return false;
    if (filters.to) {
      const end = Date.parse(filters.to);
      if (!Number.isNaN(end) && Date.parse(row.uploaded_at) > end + 24 * 60 * 60 * 1000 - 1) return false;
    }
    if (filters.q) {
      const keyword = filters.q.trim().toLowerCase();
      const hit =
        row.file_name.toLowerCase().includes(keyword) ||
        row.uploader_name.toLowerCase().includes(keyword);
      if (!hit) return false;
    }
    return true;
  }

  return {
    async summary(): Promise<ContractSummary> {
      return summarize(rows);
    },

    async list(filters: ContractFilters): Promise<ContractListResult> {
      await sleep(20);
      const filtered = rows
        .filter((row) => matches(row, filters))
        .sort((left, right) => Date.parse(right.uploaded_at) - Date.parse(left.uploaded_at));
      const pageSize = 10;
      const start = (filters.page - 1) * pageSize;
      return { items: filtered.slice(start, start + pageSize), total: filtered.length };
    },

    async job(id: string): Promise<JobSnapshot> {
      await sleep(10);
      const row = rows.find((item) => item.id === id);
      if (!row) throw new Error('合同不存在：' + id);
      const ticks = (jobTicks.get(id) ?? 0) + 1;
      jobTicks.set(id, ticks);
      const progress = Math.min(100, jobStepPercent * ticks + 10);
      const stage =
        progress >= 90 ? 'proofreading' : progress >= 60 ? 'extracting' : progress >= 30 ? 'parsing' : 'queued';
      if (progress >= 100) {
        row.status = 'confirmed';
        row.stage = null;
        row.progress = 100;
      } else {
        row.stage = stage;
        row.progress = progress;
      }
      return { status: row.status, stage: row.stage, progress: row.progress, error_code: row.error_code };
    },

    async capabilities(): Promise<Capabilities> {
      return { codes: capabilityCodes };
    },

    async members(keyword: string): Promise<OrgMember[]> {
      await sleep(60);
      const value = keyword.trim().toLowerCase();
      return MOCK_MEMBERS.filter(
        (member) =>
          member.has_contract_perm &&
          (value === '' || member.name.toLowerCase().includes(value) || member.id.includes(value)),
      );
    },

    async assign(id: string, assigneeId: string): Promise<void> {
      await sleep(60);
      const row = rows.find((item) => item.id === id);
      const member = MOCK_MEMBERS.find((item) => item.id === assigneeId);
      if (!row || !member) throw new Error('分派失败');
      row.assignee = { id: member.id, name: member.name };
      row.assigned_at = new Date().toISOString();
      if (row.status === 'pending') row.status = 'reviewing';
    },

    async claim(id: string): Promise<void> {
      const row = rows.find((item) => item.id === id);
      if (!row) throw new Error('领取失败');
      row.assignee = { id: currentUser.id, name: currentUser.name };
      row.assigned_at = new Date().toISOString();
      row.status = 'reviewing';
    },

    async retry(id: string): Promise<void> {
      const row = rows.find((item) => item.id === id);
      if (!row) throw new Error('重试失败');
      row.status = 'reviewing';
      row.stage = 'queued';
      row.progress = 0;
      row.error_code = null;
      row.job_id = 'job-' + id;
    },

    async download(id: string): Promise<{ url: string }> {
      return { url: '/api/doc/contracts/' + id + '/file?token=demo-signed-token' };
    },

    async upload(file: File, onProgress?: (percent: number) => void): Promise<UploadResult> {
      // 逐个文件进度：分 5 段推进。
      for (let step = 1; step <= 5; step += 1) {
        await sleep(uploadStepMs);
        onProgress?.(Math.round((step / 5) * 100));
      }

      const name = file.name;
      if (rows.some((row) => row.file_name === name)) {
        return { ok: false, status: 409 };
      }

      const allowedMime = SNIFFED_TYPES[extensionOf(name)] ?? [];
      if (file.type && allowedMime.length > 0 && !allowedMime.includes(file.type)) {
        // 扩展名对但内容与声明类型不符：服务端嗅探判 415。
        return { ok: false, status: 415 };
      }

      const id = 'ct-' + String(9000 + rows.length);
      rows.unshift({
        id,
        file_name: name,
        file_size: file.size,
        uploader_name: currentUser.name,
        uploaded_at: new Date().toISOString(),
        status: 'pending',
        stage: null,
        progress: 0,
        red_fields: 0,
        total_fields: 0,
        assignee: null,
        assigned_at: null,
        job_id: null,
        blocking_count: 0,
        error_code: null,
      });
      return { ok: true, status: 201, id };
    },
  };
}

export { ERROR_CODE_TEXT };
