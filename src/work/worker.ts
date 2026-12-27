/** The worker: runs a job of `jobs.ts` for the page and reports back. */
import { JOBS, type JobName } from './jobs';

interface Call {
  readonly id: number;
  readonly name: JobName;
  readonly args: unknown;
}

const scope = self as unknown as { onmessage: ((event: MessageEvent<Call>) => void) | null; postMessage(message: unknown): void };

scope.onmessage = ({ data }) => {
  const job = JOBS[data.name] as (args: unknown, report: (progress: unknown) => void) => Promise<unknown>;
  job(data.args, (progress) => scope.postMessage({ id: data.id, progress })).then(
    (result) => scope.postMessage({ id: data.id, result }),
    (error: unknown) => scope.postMessage({ id: data.id, error: error instanceof Error ? error.message : String(error) }),
  );
};
