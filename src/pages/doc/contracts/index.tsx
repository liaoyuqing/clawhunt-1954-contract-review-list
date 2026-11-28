/**
 * 合同核对任务列表页。路由：/doc/contracts
 * Tab 与角标（AC1）、5 秒轮询与 60 轮上限（AC2）、上传错误文案（AC3）、分派权限（AC4）。
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, MessagePlugin, Pagination, Tabs } from 'tdesign-react';
import { FilterBar } from '@/components/FilterBar';
import { ContractTable } from '@/components/ContractTable';
import { UploadDialog } from '@/components/UploadDialog';
import { AssignDialog } from '@/components/AssignDialog';
import { useContractsApi } from '@/app/api-context';
import { useJobPolling, POLL_MAX_ROUNDS, POLL_STOPPED_TEXT } from '@/hooks/useJobPolling';
import { nowMs } from '@/lib/clock';
import type { ContractFilters, ContractRow, ContractStatus, ContractSummary } from '@/lib/types';

export const TABS: Array<{ value: ContractStatus; label: string }> = [
  { value: 'pending', label: '待核对' },
  { value: 'reviewing', label: '核对中' },
  { value: 'confirmed', label: '已确认' },
  { value: 'rejected', label: '已驳回' },
  { value: 'failed', label: '识别失败' },
];

export const PAGE_SIZE = 10;

const EMPTY_SUMMARY: ContractSummary = { pending: 0, reviewing: 0, confirmed: 0, rejected: 0, failed: 0 };

function isStatus(value: string | null): value is ContractStatus {
  return value !== null && TABS.some((tab) => tab.value === value);
}

export default function ContractListPage() {
  const api = useContractsApi();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const tabParam = params.get('tab');
  const tab: ContractStatus = isStatus(tabParam) ? tabParam : 'pending';

  const [filters, setFilters] = useState<ContractFilters>(() => ({
    tab,
    from: params.get('from'),
    to: params.get('to'),
    assignee: params.get('assignee') ?? 'all',
    has_blocking: params.get('has_blocking') === 'true',
    q: params.get('q') ?? '',
    page: Number(params.get('page') ?? '1') || 1,
  }));

  const [rows, setRows] = useState<ContractRow[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<ContractSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<string[]>([]);
  const [uploadVisible, setUploadVisible] = useState(false);
  const [assignTarget, setAssignTarget] = useState<ContractRow | null>(null);
  const [tick, setTick] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  // 每 60 秒推进一次 now，驱动等待时长与 SLA 标签（不让每行各自计时）。
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const now = useMemo(() => nowMs() + tick * 0, [tick]);

  useEffect(() => {
    const next = new URLSearchParams();
    next.set('tab', filters.tab);
    if (filters.from) next.set('from', filters.from);
    if (filters.to) next.set('to', filters.to);
    if (filters.assignee !== 'all') next.set('assignee', filters.assignee);
    if (filters.has_blocking) next.set('has_blocking', 'true');
    if (filters.q) next.set('q', filters.q);
    if (filters.page > 1) next.set('page', String(filters.page));
    setParams(next, { replace: true });
  }, [filters, setParams]);

  useEffect(() => {
    let cancelled = false;
    void api
      .capabilities()
      .then((payload) => {
        if (!cancelled) setCapabilities(payload.codes);
      })
      .catch(() => {
        if (!cancelled) setCapabilities([]);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.list(filters);
      setRows(result.items);
      setTotal(result.total);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '未知错误');
    } finally {
      setLoading(false);
    }
  }, [api, filters]);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await api.summary());
    } catch {
      /* 角标失败不阻断列表 */
    }
  }, [api]);

  useEffect(() => {
    void loadList();
  }, [loadList, reloadNonce]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary, filters.tab, reloadNonce]);

  // 只对处理中且带 job_id 的行轮询。
  const pollTargets = useMemo(
    () => rows.filter((row) => row.status === 'reviewing' && row.job_id).map((row) => row.id),
    [rows],
  );

  const handleSettled = useCallback(() => {
    void loadList();
    void loadSummary();
  }, [loadList, loadSummary]);

  const polling = useJobPolling({ api, targets: pollTargets, onSettled: handleSettled });

  const canAssign = capabilities.includes('doc.contract.assign');
  const canClaim = capabilities.includes('doc.contract.claim');
  const canRetry = capabilities.includes('doc.contract.retry');

  const patchFilters = (patch: Partial<ContractFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
  };

  const switchTab = (value: string | number) => {
    setFilters((previous) => ({ ...previous, tab: value as ContractStatus, page: 1 }));
  };

  const handleClaim = async (row: ContractRow) => {
    try {
      await api.claim(row.id);
      void loadList();
      void loadSummary();
      void MessagePlugin.success('已领取「' + row.file_name + '」');
    } catch {
      void MessagePlugin.error('领取失败，请稍后重试');
    }
  };

  const handleRetry = async (row: ContractRow) => {
    try {
      await api.retry(row.id);
      void loadList();
      void MessagePlugin.success('已重新提交识别');
    } catch {
      void MessagePlugin.error('重试失败，请稍后重试');
    }
  };

  const handleDownload = async (row: ContractRow) => {
    try {
      const payload = await api.download(row.id);
      void MessagePlugin.info('已生成下载链接：' + payload.url);
    } catch {
      void MessagePlugin.error('下载链接获取失败');
    }
  };

  const handleAssign = async (row: ContractRow, memberId: string, memberName: string) => {
    const snapshot = rows;
    setRows((previous) =>
      previous.map((item) =>
        item.id === row.id ? { ...item, assignee: { id: memberId, name: memberName } } : item,
      ),
    );
    try {
      await api.assign(row.id, memberId);
      void loadSummary();
    } catch {
      setRows(snapshot);
      void MessagePlugin.error('分派失败，已回滚');
    }
  };

  const badgeOf = (value: ContractStatus): number => summary[value];

  return (
    <div className="page page--contracts">
      <header className="page__head">
        <div>
          <h1 className="page__title">合同核对任务</h1>
          <p className="page__subtitle">文档自动化 · 合同字段识别与报价单 · 数据范围：本会员空间</p>
        </div>
        <div className="page__actions">
          <Button theme="primary" data-testid="open-upload" onClick={() => setUploadVisible(true)}>
            上传合同
          </Button>
        </div>
      </header>

      <Tabs value={tab} onChange={switchTab} data-testid="contract-tabs">
        {TABS.map((item) => (
          <Tabs.TabPanel
            key={item.value}
            value={item.value}
            label={
              <span className="tab-label" data-testid={'tab-' + item.value}>
                <span className="tab-label__text">{item.label}</span>
                <span className="tab-label__badge" data-testid={'tab-badge-' + item.value}>
                  {badgeOf(item.value)}
                </span>
              </span>
            }
          />
        ))}
      </Tabs>

      <FilterBar value={filters} onChange={patchFilters} />

      {polling.stopped && pollTargets.length > 0 ? (
        <div className="poll-notice" data-testid="poll-stop-notice">
          <span>
            {POLL_STOPPED_TEXT}（已轮询 {POLL_MAX_ROUNDS} 次）
          </span>
          <Button variant="text" size="small" data-testid="poll-refresh" onClick={polling.refresh}>
            刷新
          </Button>
        </div>
      ) : null}

      <div className="list-meta" data-testid="list-meta">
        <span data-testid="list-total">{total}</span> 条
        {polling.rounds > 0 ? (
          <span className="list-meta__poll" data-testid="poll-rounds">
            已轮询 {polling.rounds} 次
          </span>
        ) : null}
      </div>

      <ContractTable
        rows={rows}
        loading={loading}
        error={error}
        now={now}
        jobs={polling.jobs}
        canAssign={canAssign}
        canClaim={canClaim}
        canRetry={canRetry}
        onReview={(row) => navigate('/doc/contracts/' + row.id + '/review')}
        onAssign={(row) => setAssignTarget(row)}
        onClaim={(row) => void handleClaim(row)}
        onRetry={(row) => void handleRetry(row)}
        onDownload={(row) => void handleDownload(row)}
        onReload={() => setReloadNonce((value) => value + 1)}
      />

      {total > PAGE_SIZE ? (
        <div className="pager">
          <Pagination
            total={total}
            pageSize={PAGE_SIZE}
            current={filters.page}
            showJumper
            onChange={(info) => patchFilters({ page: Number(info.current) })}
          />
        </div>
      ) : null}

      <UploadDialog
        visible={uploadVisible}
        api={api}
        onClose={() => setUploadVisible(false)}
        onUploaded={() => {
          void loadList();
          void loadSummary();
        }}
      />

      <AssignDialog
        visible={assignTarget !== null}
        api={api}
        fileName={assignTarget?.file_name ?? ''}
        onClose={() => setAssignTarget(null)}
        onSubmit={async (member) => {
          if (assignTarget) await handleAssign(assignTarget, member.id, member.name);
        }}
      />
    </div>
  );
}
