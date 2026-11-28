/** 识别阶段的文案映射（接口里的 stage 枚举 -> 界面文案）。 */

import type { DocStage } from './types';

export const STAGE_TEXT: Record<DocStage, string> = {
  queued: '排队中',
  parsing: '解析中',
  extracting: '抽取中',
  proofreading: '校对中',
};

export function stageText(stage: DocStage | null): string {
  if (!stage) return '待开始';
  return STAGE_TEXT[stage];
}

export function progressText(progress: number): string {
  const value = Math.max(0, Math.min(100, Math.round(progress)));
  return value + '%';
}
