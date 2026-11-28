/**
 * AC2：轮询 60 次后停止请求并出现刷新提示（假定时器）。
 * 校验：第 1 次在 5000ms 触发；第 60 次在 300000ms 触发；推进到第 65 次后请求数仍为 60；
 * 出现「仍在处理中，请稍后手动刷新」与刷新按钮；点击刷新后计数归零继续请求。
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderContractsPage } from './helpers';
import { makeFakeApi, makeRow } from './fake-api';
import { POLL_INTERVAL_MS, POLL_MAX_ROUNDS, POLL_STOPPED_TEXT } from '@/hooks/useJobPolling';

async function flush(times = 3) {
  for (let index = 0; index < times; index += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('AC2 轮询上限与刷新提示', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('第 1 次在 5000ms 触发，4999ms 时还没有请求', async () => {
    const handle = makeFakeApi();
    renderContractsPage({ api: handle.api });
    await flush();

    expect(handle.jobCalls()).toBe(0);
    await advance(POLL_INTERVAL_MS - 1);
    expect(handle.jobCalls()).toBe(0);

    await advance(1);
    expect(handle.jobCalls()).toBe(1);
  });

  it('第 60 次在 300000ms 触发，继续推进到第 65 次后请求数仍为 60', async () => {
    const handle = makeFakeApi();
    renderContractsPage({ api: handle.api });
    await flush();

    await advance(POLL_INTERVAL_MS * POLL_MAX_ROUNDS);
    expect(handle.jobCalls()).toBe(POLL_MAX_ROUNDS);

    await advance(POLL_INTERVAL_MS * 5);
    expect(handle.jobCalls()).toBe(POLL_MAX_ROUNDS);
  });

  it('停止后出现「仍在处理中，请稍后手动刷新」与刷新按钮', async () => {
    const handle = makeFakeApi();
    renderContractsPage({ api: handle.api });
    await flush();

    expect(screen.queryByTestId('poll-stop-notice')).toBeNull();

    await advance(POLL_INTERVAL_MS * POLL_MAX_ROUNDS);

    const notice = screen.getByTestId('poll-stop-notice');
    expect(notice).toHaveTextContent(POLL_STOPPED_TEXT);
    expect(screen.getByTestId('poll-refresh')).toBeInTheDocument();
  });

  it('点击刷新后计数归零并重新发起请求', async () => {
    const handle = makeFakeApi();
    renderContractsPage({ api: handle.api });
    await flush();

    await advance(POLL_INTERVAL_MS * POLL_MAX_ROUNDS);
    expect(handle.jobCalls()).toBe(POLL_MAX_ROUNDS);

    await act(async () => {
      fireEvent.click(screen.getByTestId('poll-refresh'));
    });
    await flush();

    await advance(POLL_INTERVAL_MS);
    expect(handle.jobCalls()).toBe(POLL_MAX_ROUNDS + 1);

    // 重新计数后再次跑满 60 轮依然会停。
    await advance(POLL_INTERVAL_MS * (POLL_MAX_ROUNDS - 1));
    expect(handle.jobCalls()).toBe(POLL_MAX_ROUNDS * 2);
    expect(screen.getByTestId('poll-stop-notice')).toBeInTheDocument();
  });

  it('行进入终态后从轮询集合移除，全部终态即停止', async () => {
    let completed = false;
    const handle = makeFakeApi({
      job: () =>
        completed
          ? { status: 'confirmed', stage: null, progress: 100 }
          : { status: 'reviewing', stage: 'proofreading', progress: 90 },
    });
    renderContractsPage({ api: handle.api });
    await flush();

    await advance(POLL_INTERVAL_MS);
    expect(handle.jobCalls()).toBe(1);

    completed = true;
    await advance(POLL_INTERVAL_MS);
    expect(handle.jobCalls()).toBe(2);

    await advance(POLL_INTERVAL_MS * 3);
    expect(handle.jobCalls()).toBe(2);
  });

  it('不轮询没有 job_id 的处理中行', async () => {
    const handle = makeFakeApi({ rows: [makeRow({ job_id: null })] });
    renderContractsPage({ api: handle.api });
    await flush();

    await advance(POLL_INTERVAL_MS * 5);
    expect(handle.jobCalls()).toBe(0);
  });
});
