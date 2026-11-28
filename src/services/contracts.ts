/**
 * 真实接口客户端（结构与 DOC-003 / DOC-008 / DOC-024 对齐）。
 * 本单不接后端，默认运行态使用 src/mocks/api.ts 的内存实现；
 * 接入后端时把 createHttpApi() 传给 ContractsApiProvider 即可，页面代码不用改。
 */

import type {
  Capabilities,
  ContractFilters,
  ContractListResult,
  ContractsApi,
  ContractSummary,
  JobSnapshot,
  OrgMember,
  UploadResult,
} from '@/lib/types';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!response.ok) {
    throw new HttpError(response.status, '请求失败：' + response.status + ' ' + url);
  }
  return (await response.json()) as T;
}

export function buildListQuery(filters: ContractFilters): string {
  const params = new URLSearchParams();
  params.set('tab', filters.tab);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.assignee) params.set('assignee', filters.assignee);
  if (filters.has_blocking) params.set('has_blocking', 'true');
  if (filters.q) params.set('q', filters.q);
  params.set('page', String(filters.page));
  return params.toString();
}

export function createHttpApi(baseUrl = ''): ContractsApi {
  return {
    summary: () => requestJson<ContractSummary>(baseUrl + '/api/doc/contracts/summary'),

    list: (filters) =>
      requestJson<ContractListResult>(baseUrl + '/api/doc/contracts?' + buildListQuery(filters)),

    job: (id, signal) =>
      requestJson<JobSnapshot>(baseUrl + '/api/doc/contracts/' + id + '/job', { signal }),

    capabilities: () => requestJson<Capabilities>(baseUrl + '/api/me/capabilities'),

    members: (keyword) =>
      requestJson<{ items: OrgMember[] }>(
        baseUrl + '/api/org/members/search?q=' + encodeURIComponent(keyword),
      ).then((payload) => payload.items),

    assign: (id, assigneeId) =>
      requestJson<unknown>(baseUrl + '/api/doc/contracts/' + id + '/assign', {
        method: 'POST',
        body: JSON.stringify({ assignee_id: assigneeId }),
      }).then(() => undefined),

    claim: (id) =>
      requestJson<unknown>(baseUrl + '/api/doc/contracts/' + id + '/claim', { method: 'POST' }).then(
        () => undefined,
      ),

    retry: (id) =>
      requestJson<unknown>(baseUrl + '/api/doc/contracts/' + id + '/retry', { method: 'POST' }).then(
        () => undefined,
      ),

    download: (id) => requestJson<{ url: string }>(baseUrl + '/api/doc/contracts/' + id + '/download'),

    upload: (file) => {
      const body = new FormData();
      body.append('file', file);
      return fetch(baseUrl + '/api/doc/contracts/upload', { method: 'POST', body }).then(
        async (response): Promise<UploadResult> => {
          if (response.ok) {
            const payload = (await response.json().catch(() => ({}))) as { id?: string };
            return { ok: true, status: response.status, id: payload.id };
          }
          return { ok: false, status: response.status };
        },
      );
    },
  };
}
