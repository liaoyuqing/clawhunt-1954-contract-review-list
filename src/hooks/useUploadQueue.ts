/**
 * 上传队列：并发上限 3，逐个文件独立进度与独立结果；
 * 单个失败不打断其余；失败条目可单独重试。
 * 提交前先做本地校验（扩展名 / 大小）给即时提示，服务端错误码仍按 lib/errors 兜底。
 */

import { useCallback, useRef, useState } from 'react';
import { preflightFile, uploadErrorText } from '@/lib/errors';
import type { ContractsApi } from '@/lib/types';

export const UPLOAD_CONCURRENCY = 3;

export type UploadState = 'queued' | 'uploading' | 'success' | 'failed' | 'aborted';

export interface UploadItem {
  key: string;
  file: File;
  name: string;
  size: number;
  state: UploadState;
  progress: number;
  /** HTTP 状态码：413 / 415 / 409 / 0（网络错误）。 */
  status: number | null;
  message: string;
}

export interface UploadQueue {
  items: UploadItem[];
  running: boolean;
  /** 仍在排队或上传中的数量（关闭弹窗时的二次确认要用）。 */
  pendingCount: number;
  successCount: number;
  failureCount: number;
  addFiles: (files: File[]) => void;
  retry: (key: string) => void;
  abortPending: () => void;
  reset: () => void;
}

let seq = 0;

function nextKey(name: string): string {
  seq += 1;
  return 'u' + seq + '-' + name;
}

export function useUploadQueue(api: ContractsApi, onUploaded?: () => void): UploadQueue {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [running, setRunning] = useState(false);
  const abortRef = useRef(false);
  const apiRef = useRef(api);
  apiRef.current = api;
  const uploadedRef = useRef(onUploaded);
  uploadedRef.current = onUploaded;

  const patch = useCallback((key: string, changes: Partial<UploadItem>) => {
    setItems((previous) =>
      previous.map((item) => (item.key === key ? { ...item, ...changes } : item)),
    );
  }, []);

  const runOne = useCallback(
    async (item: UploadItem) => {
      patch(item.key, { state: 'uploading', progress: 0, status: null, message: '' });
      try {
        const result = await apiRef.current.upload(item.file, (percent) => {
          patch(item.key, { progress: percent });
        });
        if (result.ok) {
          patch(item.key, { state: 'success', progress: 100, status: result.status });
          uploadedRef.current?.();
        } else {
          patch(item.key, {
            state: 'failed',
            status: result.status,
            message: uploadErrorText(result.status),
          });
        }
      } catch {
        patch(item.key, { state: 'failed', status: 0, message: uploadErrorText(0) });
      }
    },
    [patch],
  );

  const pump = useCallback(
    async (queue: UploadItem[]) => {
      setRunning(true);
      let cursor = 0;
      const workers: Promise<void>[] = [];
      const take = async (): Promise<void> => {
        while (cursor < queue.length) {
          if (abortRef.current) return;
          const current = queue[cursor];
          cursor += 1;
          await runOne(current);
        }
      };
      const width = Math.min(UPLOAD_CONCURRENCY, queue.length);
      for (let index = 0; index < width; index += 1) workers.push(take());
      await Promise.all(workers);
      setRunning(false);
    },
    [runOne],
  );

  const addFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      abortRef.current = false;
      const accepted: UploadItem[] = [];
      const rejected: UploadItem[] = [];

      files.forEach((file) => {
        const key = nextKey(file.name);
        const base: UploadItem = {
          key,
          file,
          name: file.name,
          size: file.size,
          state: 'queued',
          progress: 0,
          status: null,
          message: '',
        };
        const preflight = preflightFile(file);
        if (preflight) {
          rejected.push({ ...base, state: 'failed', status: preflight.status, message: preflight.text });
        } else {
          accepted.push(base);
        }
      });

      setItems((previous) => [...previous, ...accepted, ...rejected]);
      if (accepted.length > 0) void pump(accepted);
    },
    [pump],
  );

  const retry = useCallback(
    (key: string) => {
      setItems((previous) => {
        const target = previous.find((item) => item.key === key);
        if (!target) return previous;
        abortRef.current = false;
        void pump([{ ...target, state: 'queued', progress: 0, status: null, message: '' }]);
        return previous.map((item) =>
          item.key === key
            ? { ...item, state: 'queued', progress: 0, status: null, message: '' }
            : item,
        );
      });
    },
    [pump],
  );

  const abortPending = useCallback(() => {
    abortRef.current = true;
    setItems((previous) =>
      previous.map((item) =>
        item.state === 'queued' ? { ...item, state: 'aborted', message: '已取消' } : item,
      ),
    );
  }, []);

  const reset = useCallback(() => {
    abortRef.current = true;
    setItems([]);
    setRunning(false);
  }, []);

  const pendingCount = items.filter((item) => item.state === 'queued' || item.state === 'uploading').length;
  const successCount = items.filter((item) => item.state === 'success').length;
  const failureCount = items.filter((item) => item.state === 'failed').length;

  return { items, running, pendingCount, successCount, failureCount, addFiles, retry, abortPending, reset };
}
