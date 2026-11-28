/** 统一时钟。默认取真实时间；演示与截图可用 ?now=<ISO> 固定，保证 SLA 三档画面可复现。 */

let pinned: number | null = null;

export function pinClock(value: string | number | null): void {
  if (value === null) {
    pinned = null;
    return;
  }
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  pinned = Number.isNaN(parsed) ? null : parsed;
}

export function nowMs(): number {
  return pinned ?? Date.now();
}
