/** SLA 三档边界（4 小时 / 8 小时恰好等于）与等待时长格式化。 */

import { describe, expect, it } from 'vitest';
import { classifySla, formatDuration, SLA_OVERDUE_MS, SLA_WARN_MS } from '@/lib/sla';
import { formatFileSize, safeFileName } from '@/lib/format';
import { preflightFile, uploadErrorText } from '@/lib/errors';

describe('SLA 分级', () => {
  it('0 / 4h 恰好等于为正常，4h+1ms 为即将超时', () => {
    expect(classifySla(0)).toBe('normal');
    expect(classifySla(SLA_WARN_MS)).toBe('normal');
    expect(classifySla(SLA_WARN_MS + 1)).toBe('warning');
  });

  it('8h 恰好等于为即将超时，8h+1ms 为已超时', () => {
    expect(classifySla(SLA_OVERDUE_MS)).toBe('warning');
    expect(classifySla(SLA_OVERDUE_MS + 1)).toBe('overdue');
  });

  it('无起算时间（已确认 / 已驳回 / 失败）返回 null', () => {
    expect(classifySla(null)).toBeNull();
  });
});

describe('等待时长格式化', () => {
  it('超过 24 小时显示「1 天 2 小时」而不是三位数小时', () => {
    expect(formatDuration(26 * 60 * 60 * 1000)).toBe('1 天 2 小时');
    expect(formatDuration(24 * 60 * 60 * 1000)).toBe('1 天');
  });

  it('分钟与小时档', () => {
    expect(formatDuration(90 * 1000)).toBe('1 分钟');
    expect(formatDuration(3 * 60 * 60 * 1000 + 30 * 60 * 1000)).toBe('3 小时 30 分');
  });
});

describe('错误码文案映射', () => {
  it('413 / 415 / 409 逐字匹配约定文本', () => {
    expect(uploadErrorText(413)).toBe('文件超过 50MB，请压缩或拆分后重试');
    expect(uploadErrorText(415)).toBe('不支持的文件格式，仅支持 PDF、Word、JPG、PNG');
    expect(uploadErrorText(409)).toBe('同名文件已存在，如需重新识别请先在列表中删除旧记录');
  });

  it('本地校验按扩展名与体积给出同样的 413 / 415', () => {
    expect(preflightFile({ name: 'a.gif', size: 10 })?.status).toBe(415);
    expect(preflightFile({ name: 'a.pdf', size: 60 * 1024 * 1024 })?.status).toBe(413);
    expect(preflightFile({ name: 'a.pdf', size: 1024 })).toBeNull();
  });
});

describe('展示层兜底', () => {
  it('空文件名与含控制字符的文件名按「未命名文件」或清理后的值展示', () => {
    expect(safeFileName('')).toBe('未命名文件');
    expect(safeFileName('   ')).toBe('未命名文件');
    expect(safeFileName('a\u0000b.pdf')).toBe('a b.pdf');
  });

  it('文件体积按 B / KB / MB 展示', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});
