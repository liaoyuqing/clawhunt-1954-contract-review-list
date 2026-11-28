/** 分派弹窗：远程搜索同组织有核对权限的人，提交后由父组件做乐观更新。 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Dialog, Input, Radio } from 'tdesign-react';
import type { ContractsApi, OrgMember } from '@/lib/types';

export interface AssignDialogProps {
  visible: boolean;
  api: ContractsApi;
  fileName: string;
  onClose: () => void;
  onSubmit: (member: OrgMember) => Promise<void>;
}

export function AssignDialog({ visible, api, fileName, onClose, onSubmit }: AssignDialogProps) {
  const [keyword, setKeyword] = useState('');
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const timerRef = useRef(0);

  useEffect(() => {
    if (!visible) return undefined;
    setKeyword('');
    setSelected('');
    window.clearTimeout(timerRef.current);
    void api.members('').then(setMembers);
    return () => window.clearTimeout(timerRef.current);
  }, [visible, api]);

  const handleKeyword = (next: string) => {
    setKeyword(next);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      void api.members(next).then(setMembers);
    }, 300);
  };

  const current = useMemo(() => members.find((member) => member.id === selected) ?? null, [members, selected]);

  const submit = async () => {
    if (!current) return;
    setSubmitting(true);
    try {
      await onSubmit(current);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      visible={visible}
      header={'分派「' + fileName + '」'}
      width={520}
      onClose={onClose}
      onCancel={onClose}
      footer={
        <div className="dialog-foot">
          <Button variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button theme="primary" loading={submitting} disabled={!current} onClick={() => void submit()}>
            确认分派
          </Button>
        </div>
      }
    >
      <div className="assign-dialog" data-testid="assign-dialog">
        <Input
          data-testid="assign-search"
          value={keyword}
          placeholder="搜索姓名"
          onChange={(next: string) => handleKeyword(next)}
        />
        <Radio.Group
          value={selected}
          onChange={(next: string | number | boolean) => setSelected(String(next))}
        >
          {members.map((member) => (
            <Radio key={member.id} value={member.id}>
              {member.name}
            </Radio>
          ))}
        </Radio.Group>
        {members.length === 0 ? <p className="muted">没有可分派的成员</p> : null}
      </div>
    </Dialog>
  );
}
