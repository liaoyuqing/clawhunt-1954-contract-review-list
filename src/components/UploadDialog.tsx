/**
 * 上传弹窗：拖拽多文件 / 点选，并发 3，逐个进度与逐个结果；
 * 413 / 415 / 409 文案来自 lib/errors 的唯一映射点。
 */

import { useRef, useState } from 'react';
import { Button, Dialog, Progress } from 'tdesign-react';
import { useUploadQueue } from '@/hooks/useUploadQueue';
import type { ContractsApi } from '@/lib/types';
import { formatFileSize } from '@/lib/format';
import { UPLOAD_CONCURRENCY } from '@/hooks/useUploadQueue';

export interface UploadDialogProps {
  visible: boolean;
  api: ContractsApi;
  onClose: () => void;
  onUploaded: () => void;
}

export function UploadDialog({ visible, api, onClose, onUploaded }: UploadDialogProps) {
  const queue = useUploadQueue(api, onUploaded);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    queue.addFiles(Array.from(list));
    if (inputRef.current) inputRef.current.value = '';
  };

  const requestClose = () => {
    if (queue.pendingCount > 0) {
      setConfirming(true);
      return;
    }
    handleClosed();
  };

  const handleClosed = () => {
    setConfirming(false);
    queue.reset();
    onClose();
  };

  const confirmClose = () => {
    queue.abortPending();
    handleClosed();
  };

  return (
    <Dialog
      visible={visible}
      header="上传合同"
      width={720}
      footer={
        <div className="dialog-foot">
          <span className="dialog-foot__hint">
            支持 PDF、Word、JPG、PNG，单文件不超过 50MB，可一次拖入多个文件（同时上传 
            {UPLOAD_CONCURRENCY} 个）
          </span>
          <Button variant="outline" onClick={requestClose}>
            关闭
          </Button>
        </div>
      }
      onClose={requestClose}
      onCancel={requestClose}
    >
      <div
        className={'dropzone' + (dragging ? ' dropzone--active' : '')}
        data-testid="upload-dropzone"
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          handleFiles(event.dataTransfer.files);
        }}
      >
        <p className="dropzone__title">把合同文件拖到这里</p>
        <p className="dropzone__hint">或</p>
        <Button theme="primary" variant="outline" onClick={() => inputRef.current?.click()}>
          选择文件
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.docx,.jpg,.png"
          data-testid="upload-input"
          style={{ display: 'none' }}
          onChange={(event) => handleFiles(event.target.files)}
        />
      </div>

      {queue.items.length > 0 ? (
        <ul className="upload-list" data-testid="upload-list">
          {queue.items.map((item) => (
            <li key={item.key} className="upload-item" data-testid={'upload-item-' + item.key}>
              <div className="upload-item__head">
                <span className="upload-item__name">{item.name}</span>
                <span className="upload-item__size">{formatFileSize(item.size)}</span>
              </div>
              {item.state === 'success' ? (
                <p className="upload-item__ok" data-testid={'upload-ok-' + item.key}>
                  上传成功，已进入待核对
                </p>
              ) : null}
              {item.state === 'failed' ? (
                <p className="upload-item__error" data-testid={'upload-error-' + item.key}>
                  {item.message}
                  <Button variant="text" size="small" onClick={() => queue.retry(item.key)}>
                    重试
                  </Button>
                </p>
              ) : null}
              {item.state === 'aborted' ? (
                <p className="upload-item__muted">已取消</p>
              ) : null}
              {item.state === 'queued' || item.state === 'uploading' ? (
                <Progress theme="line" percentage={item.progress} size="small" label />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <Dialog
        visible={confirming}
        header="还有文件未上传完成"
        width={420}
        onClose={() => setConfirming(false)}
        onCancel={() => setConfirming(false)}
        footer={
          <div className="dialog-foot">
            <Button variant="outline" onClick={() => setConfirming(false)}>
              继续上传
            </Button>
            <Button theme="danger" onClick={confirmClose}>
              中止剩余文件
            </Button>
          </div>
        }
      >
        <p>
          还有 {queue.pendingCount} 个文件未上传完成，关闭弹窗会中止剩余文件，已上传成功的保留。
        </p>
      </Dialog>
    </Dialog>
  );
}
