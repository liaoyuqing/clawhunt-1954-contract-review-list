/** SLA 标签：三档颜色 + 文字双表达（不靠颜色单独传达状态）。 */

import type { SlaLevel } from '@/lib/sla';
import { SLA_TEXT } from '@/lib/sla';

export function SlaTag({ level }: { level: SlaLevel | null }) {
  if (!level) return <span className="muted">—</span>;
  return (
    <span className={'sla sla--' + level} data-sla={level} data-testid={'sla-' + level}>
      {SLA_TEXT[level]}
    </span>
  );
}
