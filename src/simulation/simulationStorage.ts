import { readGameData, updateGameData } from '../storage/indexedDb.ts';
import type { ExperimentReport, SweepReport } from './types.ts';

const STORAGE_KEY = 'simulation-reports';
const STORAGE_VERSION = 1 as const;

export type SimulationReport = ExperimentReport | SweepReport;
export type SimulationReportType = 'experiment' | 'sweep';

export type SavedExperimentReport = {
  id: string;
  createdAt: string;
  type: 'experiment';
  report: ExperimentReport;
};

export type SavedSweepReport = {
  id: string;
  createdAt: string;
  type: 'sweep';
  report: SweepReport;
};

export type SavedSimulationReport = SavedExperimentReport | SavedSweepReport;

export type SimulationReportEnvelope = {
  version: typeof STORAGE_VERSION;
  records: SavedSimulationReport[];
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isCreatedAt(value: unknown): value is string {
  return isText(value) && Number.isFinite(Date.parse(value));
}

function isExperimentReport(value: unknown): value is ExperimentReport {
  return isObject(value)
    && value.formatVersion === 1
    && isObject(value.metadata)
    && isObject(value.config)
    && isObject(value.baseline)
    && isObject(value.variant)
    && isObject(value.comparison);
}

function isSweepReport(value: unknown): value is SweepReport {
  if (!isObject(value)
    || value.formatVersion !== 1
    || !isObject(value.config)
    || !isObject(value.config.experiment)
    || !isObject(value.config.target)
    || !Array.isArray(value.results)) {
    return false;
  }
  return value.results.every(result => isObject(result)
    && typeof result.level === 'number'
    && Number.isFinite(result.level)
    && isExperimentReport(result.report));
}

function invalidEnvelope(): Error {
  return new Error('Saved simulation reports are invalid or from an unsupported version. Existing data was not changed.');
}

function validateEnvelope(value: unknown): SimulationReportEnvelope {
  if (!isObject(value) || value.version !== STORAGE_VERSION || !Array.isArray(value.records)) {
    throw invalidEnvelope();
  }

  const ids = new Set<string>();
  for (const record of value.records) {
    if (!isObject(record)
      || !isText(record.id)
      || !isCreatedAt(record.createdAt)
      || (record.type !== 'experiment' && record.type !== 'sweep')
      || ids.has(record.id)
      || (record.type === 'experiment'
        ? !isExperimentReport(record.report)
        : !isSweepReport(record.report))) {
      throw invalidEnvelope();
    }
    ids.add(record.id);
  }

  return value as SimulationReportEnvelope;
}

function emptyEnvelope(): SimulationReportEnvelope {
  return { version: STORAGE_VERSION, records: [] };
}

function createSavedReport(report: SimulationReport): SavedSimulationReport {
  const id = globalThis.crypto?.randomUUID();
  if (!id) throw new Error('Could not generate an id for the saved simulation report.');

  const createdAt = new Date().toISOString();
  if (isExperimentReport(report)) return { id, createdAt, type: 'experiment', report };
  if (isSweepReport(report)) return { id, createdAt, type: 'sweep', report };
  throw new Error('The simulation report is invalid or from an unsupported version. Nothing was saved.');
}

function requireReportId(id: string): void {
  if (!isText(id)) throw new Error('A saved simulation report id is required.');
}

export async function saveSimulationReport(report: SimulationReport): Promise<SavedSimulationReport> {
  const saved = createSavedReport(report);
  return updateGameData<unknown, SavedSimulationReport>(STORAGE_KEY, current => {
    const envelope = current === undefined ? emptyEnvelope() : validateEnvelope(current);
    return {
      value: { version: STORAGE_VERSION, records: [...envelope.records, saved] },
      result: saved,
    };
  });
}

export async function loadSimulationReports(): Promise<SavedSimulationReport[]> {
  const stored = await readGameData<unknown>(STORAGE_KEY);
  if (stored === undefined) return [];
  const envelope = validateEnvelope(stored);
  return [...envelope.records].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
}

export async function loadSimulationReport(id: string): Promise<SavedSimulationReport | undefined> {
  requireReportId(id);
  const reports = await loadSimulationReports();
  return reports.find(report => report.id === id);
}

export async function deleteSimulationReport(id: string): Promise<void> {
  requireReportId(id);
  await updateGameData<unknown, void>(STORAGE_KEY, current => {
    const envelope = current === undefined ? emptyEnvelope() : validateEnvelope(current);
    return {
      value: { version: STORAGE_VERSION, records: envelope.records.filter(report => report.id !== id) },
      result: undefined,
    };
  });
}
