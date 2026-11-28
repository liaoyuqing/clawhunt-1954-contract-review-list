/** 合同核对任务表格：九列 + 操作列，行操作按状态与权限渲染。 */

import { Button, Progress, Table } from 'tdesign-react';
import type { PrimaryTableCol, TableRowData } from 'tdesign-react';
import type { ContractRow, DocStage } from '@/lib/types';
import { formatDateTime, formatFileSize, safeFileName } from '@/lib/format';
import { formatDuration, classifySla, waitDurationMs } from '@/lib/sla';
import { progressText, stageText } from '@/lib/stages';
import { ERROR_CODE_TEXT } from '@/mocks/fixtures';
import { SlaTag } from './SlaTag';
import type { JobState } from '@/hooks/useJobPolling';

export interface ContractTableProps {
  rows: ContractRow[];
  loading: boolean;
  error: string | null;
  now: number;
  jobs: Record<string, JobState>;
  canAssign: boolean;
  canClaim: boolean;
  canRetry: boolean;
  onReview: (row: ContractRow) => void;
  onAssign: (row: ContractRow) => void;
  onClaim: (row: ContractRow) => void;
  onRetry: (row: ContractRow) => void;
  onDownload: (row: ContractRow) => void;
  onReload: () => void;
}

/** 处理中的行优先用轮询拿到的最新快照，其余用列表返回值。 */
function liveView(row: ContractRow, jobs: Record<string, JobState>) {
  const job = jobs[row.id];
  const status = job?.status ?? row.status;
  const stage: DocStage | null = job?.stage ?? row.stage;
  const progress = job ? job.progress : row.progress;
  return { status, stage, progress };
}

export function ContractTable(props: ContractTableProps) {
  const { rows, loading, error, now, jobs, canAssign, canClaim, canRetry } = props;

  const columns: PrimaryTableCol<TableRowData>[] = [
    {
      colKey: 'file_name',
      title: '文件名',
      width: 260,
      ellipsis: true,
      cell: ({ row }) => {
        const data = row as unknown as ContractRow;
        return (
          <div className="cell-file" title={safeFileName(data.file_name)}>
            <span className="cell-file__name">{safeFileName(data.file_name)}</span>
            <span className="cell-file__size">{formatFileSize(data.file_size)}</span>
          </div>
        );
      },
    },
    {
      colKey: 'uploader_name',
      title: '上传人',
      width: 96,
      cell: ({ row }) => (row as unknown as ContractRow).uploader_name,
    },
    {
      colKey: 'uploaded_at',
      title: '上传时间',
      width: 148,
      cell: ({ row }) => formatDateTime((row as unknown as ContractRow).uploaded_at),
    },
    {
      colKey: 'progress',
      title: '识别进度',
      width: 180,
      cell: ({ row }) => {
        const data = row as unknown as ContractRow;
        const live = liveView(data, jobs);
        if (live.status === 'failed') {
          return (
            <span className="progress-failed" data-testid={'progress-' + data.id}>
              {data.error_code ? ERROR_CODE_TEXT[data.error_code] ?? '识别失败' : '识别失败'}
            </span>
          );
        }
        if (live.status === 'confirmed' || live.status === 'rejected') {
          return (
            <span className="muted" data-testid={'progress-' + data.id}>
              {live.status === 'confirmed' ? '已完成' : '已驳回'}
            </span>
          );
        }
        return (
          <div className="cell-progress" data-testid={'progress-' + data.id}>
            <Progress
              theme="line"
              percentage={live.progress}
              label={false}
              size="small"
              status={live.status === 'reviewing' ? 'active' : undefined}
            />
            <span className="cell-progress__text">
              {stageText(live.stage)} · {progressText(live.progress)}
            </span>
          </div>
        );
      },
    },
    {
      colKey: 'fields',
      title: '红字段 / 字段总数',
      width: 132,
      cell: ({ row }) => {
        const data = row as unknown as ContractRow;
        const red = data.red_fields;
        return (
          <span className="cell-fields" data-testid={'fields-' + data.id}>
            <span className={red > 0 ? 'cell-fields__red' : 'cell-fields__zero'}>{red}</span>
            <span className="cell-fields__sep">/</span>
            <span>{data.total_fields}</span>
          </span>
        );
      },
    },
    {
      colKey: 'assignee',
      title: '处理人',
      width: 96,
      cell: ({ row }) => {
        const data = row as unknown as ContractRow;
        return data.assignee ? (
          <span>{data.assignee.name}</span>
        ) : (
          <span className="muted">未分派</span>
        );
      },
    },
    {
      colKey: 'wait',
      title: '等待时长',
      width: 112,
      cell: ({ row }) => formatDuration(waitDurationMs(row as unknown as ContractRow, now)),
    },
    {
      colKey: 'sla',
      title: 'SLA',
      width: 96,
      cell: ({ row }) => <SlaTag level={classifySla(waitDurationMs(row as unknown as ContractRow, now))} />,
    },
    {
      colKey: 'action',
      title: '操作',
      width: 300,
      cell: ({ row }) => {
        const data = row as unknown as ContractRow;
        const live = liveView(data, jobs);
        const canReview = live.status === 'pending' || live.status === 'reviewing';
        return (
          <div className="cell-actions" data-testid={'actions-' + data.id}>
            {canReview ? (
              <Button
                theme="primary"
                variant="text"
                size="small"
                onClick={() => props.onReview(data)}
              >
                开始核对
              </Button>
            ) : null}
            {canAssign && canReview ? (
              <Button variant="text" size="small" onClick={() => props.onAssign(data)}>
                分派
              </Button>
            ) : null}
            {canClaim && live.status === 'pending' ? (
              <Button variant="text" size="small" onClick={() => props.onClaim(data)}>
                领取
              </Button>
            ) : null}
            {live.status === 'failed' && canRetry ? (
              <Button variant="text" size="small" onClick={() => props.onRetry(data)}>
                重试
              </Button>
            ) : null}
            <Button variant="text" size="small" onClick={() => props.onDownload(data)}>
              下载原件
            </Button>
          </div>
        );
      },
    },
  ];

  if (error) {
    return (
      <div className="list-error" data-testid="list-error">
        <p>列表加载失败：{error}</p>
        <Button theme="primary" size="small" onClick={props.onReload}>
          重试
        </Button>
      </div>
    );
  }

  return (
    <div className="table-wrap" data-testid="contract-table">
      <Table
        rowKey="id"
        data={rows as unknown as TableRowData[]}
        columns={columns}
        loading={loading}
        size="medium"
        hover
        stripe
        empty="没有符合条件的合同"
      />
    </div>
  );
}
