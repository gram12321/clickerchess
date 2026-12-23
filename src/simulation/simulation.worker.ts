import { runExperiment, runSweep } from './experiment.ts';
import type {
  ExperimentConfig,
  ExperimentProgress,
  ExperimentReport,
  SweepConfig,
  SweepReport,
} from './types.ts';

type WorkerRequest =
  | { type: 'experiment'; runId: number; config: ExperimentConfig }
  | { type: 'sweep'; runId: number; config: SweepConfig };
type WorkerResponse =
  | { type: 'progress'; runId: number; progress: ExperimentProgress }
  | { type: 'complete-experiment'; runId: number; report: ExperimentReport }
  | { type: 'complete-sweep'; runId: number; report: SweepReport }
  | { type: 'error'; runId: number; message: string };

type SimulationWorkerScope = {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse) => void;
};

const workerScope = self as unknown as SimulationWorkerScope;

workerScope.onmessage = event => {
  const { runId } = event.data;
  const onProgress = (progress: ExperimentProgress) => {
    workerScope.postMessage({ type: 'progress', runId, progress });
  };
  try {
    if (event.data.type === 'experiment') {
      const report = runExperiment(event.data.config, onProgress);
      workerScope.postMessage({ type: 'complete-experiment', runId, report });
    } else {
      const report = runSweep(event.data.config, onProgress);
      workerScope.postMessage({ type: 'complete-sweep', runId, report });
    }
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      runId,
      message: error instanceof Error ? error.message : 'The simulation failed unexpectedly.',
    });
  }
};
