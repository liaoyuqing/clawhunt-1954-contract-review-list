/** 筛选栏：上传时间范围、处理人（含「我的」「未分派」）、仅看有阻断问题、关键词（300ms 防抖）。 */

import { useEffect, useRef, useState } from 'react';
import { DateRangePicker, Input, Select, Switch } from 'tdesign-react';
import type { ContractFilters } from '@/lib/types';

export interface FilterBarProps {
  value: ContractFilters;
  onChange: (patch: Partial<ContractFilters>) => void;
}

const ASSIGNEE_OPTIONS = [
  { label: '全部处理人', value: 'all' },
  { label: '我的', value: 'me' },
  { label: '未分派', value: 'unassigned' },
];

export function FilterBar({ value, onChange }: FilterBarProps) {
  const [keyword, setKeyword] = useState(value.q);
  const timerRef = useRef(0);

  useEffect(() => {
    setKeyword(value.q);
  }, [value.q]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const handleKeyword = (next: string) => {
    setKeyword(next);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      onChange({ q: next, page: 1 });
    }, 300);
  };

  return (
    <div className="filters" data-testid="filter-bar">
      <div className="filters__field">
        <label className="filters__label">上传时间</label>
        <DateRangePicker
          data-testid="filter-date-range"
          clearable
          value={[value.from ?? '', value.to ?? '']}
          placeholder={['开始日期', '结束日期']}
          onChange={(next: unknown) => {
            const pair = (Array.isArray(next) ? next : []) as Array<string | number | undefined>;
            const from = pair[0] ? String(pair[0]) : null;
            const to = pair[1] ? String(pair[1]) : null;
            onChange({ from, to, page: 1 });
          }}
        />
      </div>

      <div className="filters__field">
        <label className="filters__label">处理人</label>
        <Select
          data-testid="filter-assignee"
          options={ASSIGNEE_OPTIONS}
          value={value.assignee}
          onChange={(next: unknown) => {
            onChange({ assignee: String(next), page: 1 });
          }}
        />
      </div>

      <div className="filters__field filters__field--switch">
        <label className="filters__label">仅看有阻断问题</label>
        <Switch
          data-testid="filter-blocking"
          value={value.has_blocking}
          onChange={(next: boolean) => onChange({ has_blocking: next, page: 1 })}
        />
      </div>

      <div className="filters__field filters__field--grow">
        <label className="filters__label">关键词</label>
        <Input
          data-testid="filter-keyword"
          clearable
          value={keyword}
          placeholder="文件名或上传人"
          onChange={(next: string) => handleKeyword(next)}
        />
      </div>
    </div>
  );
}
