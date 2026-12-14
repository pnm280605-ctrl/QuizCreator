import { useSyncExternalStore } from 'react';

/** Trạng thái tiến trình xử lý tài liệu, giữ lại khi chuyển trang. */
export interface JobState {
  message: string;
  fraction: number;
  running: boolean;
  log: string[];
}

const jobs = new Map<string, JobState>();
const listeners = new Set<() => void>();
let snapshot: ReadonlyMap<string, JobState> = new Map();

function emit() {
  snapshot = new Map(jobs);
  listeners.forEach((l) => l());
}

export function updateJob(id: string, patch: Partial<JobState>) {
  const prev = jobs.get(id) ?? { message: '', fraction: 0, running: false, log: [] };
  const next = { ...prev, ...patch };
  if (patch.message && patch.message !== prev.message) next.log = [...prev.log.slice(-30), patch.message];
  jobs.set(id, next);
  emit();
}

export function clearJob(id: string) {
  jobs.delete(id);
  emit();
}

export function useJobs(): ReadonlyMap<string, JobState> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );
}
