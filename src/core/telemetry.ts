export interface TimingSample {
  operation: string;
  durationMs: number;
  timestampIso: string;
}

const MAX_TIMING_SAMPLES = 50;
const timingHistory: TimingSample[] = [];

export function measureSyncExecution<T>(
  operation: string,
  fn: () => T,
): { result: T; durationMs: number } {
  const start = performance.now();
  const result = fn();
  const durationMs = Math.max(0, Number((performance.now() - start).toFixed(4)));

  timingHistory.push({
    operation,
    durationMs,
    timestampIso: new Date().toISOString(),
  });
  if (timingHistory.length > MAX_TIMING_SAMPLES) {
    timingHistory.shift();
  }

  return { result, durationMs };
}

export function getTimingHistory(): readonly TimingSample[] {
  return [...timingHistory];
}

export function clearTimingHistory(): void {
  timingHistory.length = 0;
}
