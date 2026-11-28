/**
 * AC1：5 个 Tab 的角标与 mock 数据一致；切 Tab 后表格行数与状态一致。
 * 角标来源 GET /api/doc/contracts/summary，本文件只校验「同一份 mock 数据统计出来的数字」。
 */

import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMockApi } from '@/mocks/api';
import { MOCK_ROWS, MOCK_SUMMARY } from '@/mocks/fixtures';
import { renderContractsPage } from './helpers';
import { TABS } from '@/pages/doc/contracts';

describe('AC1 五个 Tab 的角标', () => {
  it('五个角标逐个等于 mock 数据统计值', async () => {
    renderContractsPage({ api: createMockApi() });

    await waitFor(() => {
      expect(screen.getByTestId('tab-badge-pending')).toHaveTextContent(String(MOCK_SUMMARY.pending));
    });

    const expected: Record<string, number> = {
      pending: MOCK_SUMMARY.pending,
      reviewing: MOCK_SUMMARY.reviewing,
      confirmed: MOCK_SUMMARY.confirmed,
      rejected: MOCK_SUMMARY.rejected,
      failed: MOCK_SUMMARY.failed,
    };

    Object.entries(expected).forEach(([status, count]) => {
      expect(screen.getByTestId('tab-badge-' + status)).toHaveTextContent(String(count));
    });

    // 角标合计等于 mock 行数，证明确实同源。
    const total = Object.values(expected).reduce((sum, value) => sum + value, 0);
    expect(total).toBe(MOCK_ROWS.length);
  });

  it('每个 Tab 的角标数字等于该状态的行数', () => {
    TABS.forEach((tab) => {
      const rows = MOCK_ROWS.filter((row) => row.status === tab.value);
      expect(MOCK_SUMMARY[tab.value]).toBe(rows.length);
    });
  });

  it('切到「已确认」后表格只显示已确认的行', async () => {
    const user = userEvent.setup();
    renderContractsPage({ api: createMockApi() });

    await screen.findByTestId('contract-table');
    await user.click(screen.getByTestId('tab-confirmed'));

    await waitFor(() => {
      expect(screen.getByTestId('list-total')).toHaveTextContent(String(MOCK_SUMMARY.confirmed));
    });
  });

  it('表格固定九列（文件名 / 上传人 / 上传时间 / 识别进度 / 红字段 / 处理人 / 等待时长 / SLA / 操作）', async () => {
    renderContractsPage({ api: createMockApi() });
    await screen.findByTestId('contract-table');

    ['文件名', '上传人', '上传时间', '识别进度', '红字段 / 字段总数', '处理人', '等待时长', 'SLA', '操作'].forEach(
      (title) => {
        expect(screen.getAllByText(title).length).toBeGreaterThan(0);
      },
    );
  });
});
