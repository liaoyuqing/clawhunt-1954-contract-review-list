/** 合同核对任务列表的类型定义，字段与 DOC-003 / DOC-008 / DOC-024 的接口结构对齐。 */

export type ContractStatus = 'pending' | 'reviewing' | 'confirmed' | 'rejected' | 'failed';

export type DocStage = 'queued' | 'parsing' | 'extracting' | 'proofreading';

export type AssigneeFilter = 'all' | 'me' | 'unassigned';

export interface Assignee {
  id: string;
  name: string;
}

export interface ContractRow {
  id: string;
  file_name: string;
  file_size: number;
  uploader_name: string;
  uploaded_at: string;
  status: ContractStatus;
  stage: DocStage | null;
  progress: number;
  red_fields: number;
  total_fields: number;
  assignee: Assignee | null;
  assigned_at: string | null;
  job_id: string | null;
  blocking_count: number;
  error_code: string | null;
}

export interface ContractSummary {
  pending: number;
  reviewing: number;
  confirmed: number;
  rejected: number;
  failed: number;
}

export interface JobSnapshot {
  status: ContractStatus;
  stage: DocStage | null;
  progress: number;
  error_code?: string | null;
}

export interface ContractFilters {
  tab: ContractStatus;
  from: string | null;
  to: string | null;
  assignee: string;
  has_blocking: boolean;
  q: string;
  page: number;
}

export interface ContractListResult {
  items: ContractRow[];
  total: number;
}

export interface Capabilities {
  codes: string[];
}

export interface OrgMember {
  id: string;
  name: string;
  has_contract_perm: boolean;
}

export interface UploadResult {
  ok: boolean;
  status: number;
  id?: string;
}

/** 页面依赖的接口集合。测试里注入替身，运行时用 services/contracts.ts 的实现。 */
export interface ContractsApi {
  summary(): Promise<ContractSummary>;
  list(filters: ContractFilters): Promise<ContractListResult>;
  job(id: string, signal?: AbortSignal): Promise<JobSnapshot>;
  capabilities(): Promise<Capabilities>;
  members(keyword: string): Promise<OrgMember[]>;
  assign(id: string, assigneeId: string): Promise<void>;
  claim(id: string): Promise<void>;
  retry(id: string): Promise<void>;
  download(id: string): Promise<{ url: string }>;
  upload(file: File, onProgress?: (percent: number) => void): Promise<UploadResult>;
}
