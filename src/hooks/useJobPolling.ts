/**
 * 识别进度轮询：单个 setInterval 汇总所有处理中的行，每 5 秒一轮，
 * 最多 60 轮（= 300000ms）后停止并发起「手动刷新」提示。
 * 计数按轮次而不是请求数；行进入终态就从轮询集合里移除；页面不可见时暂停。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ContractsApi, ContractStatus, DocStage, JobSnapshot } from '@/lib/types';

export const POLL_INTERVAL_MS = 5000;
export const POLL_MAX_ROUNDS = 60;
export const POLL_STOPPED_TEXT = '仍在处理中，请稍后手动刷新';

export interface JobState {
  status: ContractStatus;
  stage: DocStage | null;
  progress: number;
}

export interface PollingOptions {
  api: ContractsApi;
  /** 需要轮询的合同 id；只放 status=processing 且 job_id 存在、尚未到终态的行。 */
  targets: string[];
  intervalMs?: number;
  maxRounds?: number;
  /** 轮次用尽或全部终态后回调一次，用于刷新列表与角标。 */
  onSettled?: () => void;
}

export interface PollingResult {
  jobs: Record<string, JobState>;
  rounds: number;
  stopped: boolean;
  refresh: () => void;
}

function keyOf(list: string[]): string {
  return list.slice().sort().join(',');
}

function isTerminal(status: ContractStatus): boolean {
  return status === 'confirmed' || status === 'rejected' || status === 'failed';
}

export function useJobPolling({
  api,
  targets,
  intervalMs = POLL_INTERVAL_MS,
  maxRounds = POLL_MAX_ROUNDS,
  onSettled,
}: PollingOptions): PollingResult {
  const [jobs, setJobs] = useState<Record<string, JobState>>({});
  const [rounds, setRounds] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [runId, setRunId] = useState(0);

  const aliveRef = useRef<string[]>(targets.slice());
  const roundsRef = useRef(0);
  const settledRef = useRef(false);
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;

  const targetKey = keyOf(targets);
  const targetsRef = useRef(targets);
  targetsRef.current = targets;

  useEffect(() => {
    aliveRef.current = targetsRef.current.slice();
    roundsRef.current = 0;
    settledRef.current = false;
    setRounds(0);
    setStopped(false);
    setJobs({});
  }, [targetKey, runId]);

  useEffect(() => {
    if (targets.length === 0) return undefined;

    let cancelled = false;
    const controller = new AbortController();
    let timer = 0;

    const stop = () => {
      window.clearInterval(timer);
      setStopped(true);
      if (!settledRef.current) {
        settledRef.current = true;
        onSettledRef.current?.();
      }
    };

    const tick = async () => {
      if (cancelled) return;
      // 页面不可见时不发请求，也不计轮次；可见后由 visibilitychange 立即补一次。
      if (document.hidden) return;
      if (roundsRef.current >= maxRounds) {
        return;
      }

      const batch = aliveRef.current.slice();
      if (batch.length === 0) {
        stop();
        return;
      }

      const results = await Promise.all(
        batch.map((id) =>
          api
            .job(id, controller.signal)
            .then((snapshot: JobSnapshot) => ({ id, snapshot }))
            .catch(() => null),
        ),
      );
      if (cancelled) return;

      setJobs((previous) => {
        const next = { ...previous };
        results.forEach((entry) => {
          if (!entry) return;
          next[entry.id] = {
            status: entry.snapshot.status,
            stage: entry.snapshot.stage,
            progress: entry.snapshot.progress,
          };
        });
        return next;
      });

      aliveRef.current = aliveRef.current.filter((id) => {
        const entry = results.find((item) => item !== null && item.id === id);
        if (!entry) return true;
        return !isTerminal(entry.snapshot.status);
      });

      roundsRef.current += 1;
      setRounds(roundsRef.current);

      if (aliveRef.current.length === 0 || roundsRef.current >= maxRounds) {
        stop();
      }
    };

    timer = window.setInterval(() => {
      void tick();
    }, intervalMs);

    const onVisible = () => {
      if (!document.hidden) void tick();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      controller.abort();
    };
  }, [targetKey, runId, api, intervalMs, maxRounds, targets.length]);

  const refresh = useCallback(() => {
    settledRef.current = false;
    roundsRef.current = 0;
    aliveRef.current = targetsRef.current.slice();
    setRounds(0);
    setStopped(false);
    setJobs({});
    setRunId((value) => value + 1);
  }, []);

  return { jobs, rounds, stopped, refresh };
}
