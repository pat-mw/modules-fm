/**
 * Compact relative-time formatter: `Xs ago` / `Xm ago` / `Xh ago` /
 * `Xd ago` / `Xw ago` / `just now`. Kept small on purpose — the list
 * only needs coarse granularity and the builder's save status has
 * different copy.
 */
export function formatRelativeTime(input: Date | string | number): string {
  const date = input instanceof Date ? input : new Date(input);
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 0) return 'in the future';
  const sec = Math.floor(diffMs / 1000);
  if (sec < 10) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d ago`;
  const wk = Math.floor(day / 7);
  if (wk < 52) return `${wk}w ago`;
  const yr = Math.floor(day / 365);
  return `${yr}y ago`;
}
