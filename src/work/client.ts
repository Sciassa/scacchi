/**
 * Hands a job to the worker. One worker for the whole app, started the
 * first time it is needed. Where a worker cannot be had, or cannot be given
 * what the job needs (not every browser can pass a stream), the job runs on
 * the page: slower to the touch, but the same result.
 */
import { JOBS, type JobArgs, type JobName, type JobProgress, type JobResult } from './jobs';

interface Pending {
  resolve(value: unknown): void;
  reject(error: Error): void;
  report(progress: unknown): void;
}

let worker: Worker | null | undefined;
let serial = 0;
const pending = new Map<number, Pending>();

function start(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === 'undefined') return (worker = null);
  try {
    const made = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    made.onmessage = ({ data }: MessageEvent<{ id: number; progress?: unknown; result?: unknown; error?: string }>) => {
      const call = pending.get(data.id);
      if (!call) return;
      if ('progress' in data) return call.report(data.progress);
      pending.delete(data.id);
      if (data.error !== undefined) call.reject(new Error(data.error));
      else call.resolve(data.result);
    };
    made.onerror = () => {
      // The worker died: whoever was waiting is told, and the next job runs on the page.
      for (const call of pending.values()) call.reject(new Error('worker'));
      pending.clear();
      worker = null;
    };
    return (worker = made);
  } catch {
    return (worker = null);
  }
}

export interface WorkOptions<K extends JobName> {
  /** What is given to the worker for good: streams, buffers. */
  readonly transfer?: Transferable[];
  readonly report?: (progress: JobProgress<K>) => void;
}

export function work<K extends JobName>(name: K, args: JobArgs<K>, options: WorkOptions<K> = {}): Promise<JobResult<K>> {
  const report = (options.report ?? (() => {})) as (progress: unknown) => void;
  const here = (): Promise<JobResult<K>> => (JOBS[name] as (args: unknown, report: (progress: unknown) => void) => Promise<unknown>)(args, report) as Promise<JobResult<K>>;
  const target = start();
  if (!target) return here();
  const id = ++serial;
  const answer = new Promise<JobResult<K>>((resolve, reject) => pending.set(id, { resolve: resolve as (value: unknown) => void, reject, report }));
  try {
    target.postMessage({ id, name, args }, options.transfer ?? []);
  } catch {
    // This browser cannot pass the stream: nothing was handed over, so read it here.
    pending.delete(id);
    return here();
  }
  return answer;
}
