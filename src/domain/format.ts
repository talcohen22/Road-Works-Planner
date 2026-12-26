/** [1,2,3,7] -> "days 1–3, 7" */
export function formatDays(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const from = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    ranges.push(from === sorted[i] ? `${from}` : `${from}–${sorted[i]}`);
  }
  return `${sorted.length === 1 ? 'day' : 'days'} ${ranges.join(', ')}`;
}

export const range = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
