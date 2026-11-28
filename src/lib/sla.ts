/** SLA 分级与等待时长。阈值：<=4h 正常，>4h 且 <=8h 即将超时，>8h 已超时。 */

import type { ContractStatus } from './types';

export const SLA_WARN_MS = 4 * 60 * 60 * 1000;
export const SLA_OVERDUE_MS = 8 * 60 * 60 * 1000;

export type SlaLevel = 'normal' | 'warning' | 'overdue';

export const SLA_TEXT: Record<SlaLevel, string> = {
  normal: '正常',
  warning: '即将超时',
  overdue: '已超时',
};

/** 等待时长的起算点：待核对看上传时间，核对中看分派时间，其余状态不计。 */
export function waitStartTime(row: {
  status: ContractStatus;
  uploaded_at: string;
  assigned_at: string | null;
}): number | null {
  if (row.status === 'pending') {
    const value = Date.parse(row.uploaded_at);
    return Number.isNaN(value) ? null : value;
  }
  if (row.status === 'reviewing') {
    const value = Date.parse(row.assigned_at ?? row.uploaded_at);
    return Number.isNaN(value) ? null : value;
  }
  return null;
}

export function waitDurationMs(row: { status: ContractStatus; uploaded_at: string; assigned_at: string | null }, now: number): number | null {
  const start = waitStartTime(row);
  if (start === null) return null;
  return Math.max(0, now - start);
}

export function classifySla(durationMs: number | null): SlaLevel | null {
  if (durationMs === null) return null;
  if (durationMs > SLA_OVERDUE_MS) return 'overdue';
  if (durationMs > SLA_WARN_MS) return 'warning';
  return 'normal';
}

export function formatDuration(durationMs: number | null): string {
  if (durationMs === null) return '—';
  const totalMinutes = Math.floor(durationMs / 60000);
  if (totalMinutes < 1) return '刚刚';
  if (totalMinutes < 60) return totalMinutes + ' 分钟';
  const hours = Math.floor(totalMinutes / 60);
  if (hours < 24) {
    const minutes = totalMinutes % 60;
    return minutes === 0 ? hours + ' 小时' : hours + ' 小时 ' + minutes + ' 分';
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours === 0 ? days + ' 天' : days + ' 天 ' + restHours + ' 小时';
}
