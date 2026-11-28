/**
 * AC4：无分派权限的 mock 用户看不到分派按钮（按钮不渲染，不是禁用）。
 */

import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderContractsPage } from './helpers';
import { FULL_CAPS, makeFakeApi, makeRow } from './fake-api';

describe('AC4 分派权限', () => {
  it('无 doc.contract.assign 时「分派」按钮不渲染，其余行操作仍在', async () => {
    const handle = makeFakeApi({
      rows: [makeRow({ id: 'ct-noperm', status: 'reviewing' })],
      capabilities: ['doc.contract.claim', 'doc.contract.retry'],
    });
    renderContractsPage({ api: handle.api });
    await screen.findByTestId('contract-table');

    await waitFor(() => {
      expect(screen.getByTestId('actions-ct-noperm')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: '分派' })).toBeNull();
    expect(screen.getByRole('button', { name: '开始核对' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '下载原件' })).toBeInTheDocument();
  });

  it('有 doc.contract.assign 时「分派」按钮存在且可打开分派弹窗', async () => {
    const user = userEvent.setup();
    const handle = makeFakeApi({
      rows: [makeRow({ id: 'ct-perm', status: 'reviewing' })],
      capabilities: FULL_CAPS,
    });
    renderContractsPage({ api: handle.api });
    await screen.findByTestId('contract-table');

    const assignButton = await screen.findByRole('button', { name: '分派' });
    await user.click(assignButton);

    await screen.findByTestId('assign-dialog');
  });

  it('待核对的未分派行显示「未分派」，有权限时同时出现「领取」', async () => {
    const handle = makeFakeApi({
      rows: [makeRow({ id: 'ct-claim', status: 'pending', assignee: null, assigned_at: null, job_id: null })],
      summary: { pending: 1, reviewing: 0 },
      capabilities: FULL_CAPS,
    });
    renderContractsPage({ api: handle.api, route: '/doc/contracts?tab=pending' });
    await screen.findByTestId('contract-table');

    expect(screen.getAllByText('未分派').length).toBeGreaterThan(0);
    expect(await screen.findByRole('button', { name: '领取' })).toBeInTheDocument();
  });
});
