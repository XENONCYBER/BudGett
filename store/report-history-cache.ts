import type { Transaction } from "./transaction-store";

const reuseMs = 10_000;
const handoffMs = 250;
const maxCachedReports = 4;

type ReportRequest = {
  result: Promise<Transaction[] | undefined>;
  readers: number;
  idleUntil: number;
  expiresAt?: number;
};

const reports = new Map<string, ReportRequest>();

export function clearReportHistory() {
  reports.clear();
}

export function readReportHistory(uid: string, range: string, load: (isActive: () => boolean) => Promise<Transaction[]>) {
  const key = JSON.stringify([uid, range]);
  const now = Date.now();
  for (const [id, entry] of reports) {
    if (entry.expiresAt !== undefined && entry.expiresAt <= now) reports.delete(id);
  }

  let request = reports.get(key);
  if (!request) {
    const result = Promise.resolve().then(() => load(() => {
      if (reports.get(key) !== created) return false;
      if (created.readers || Date.now() < created.idleUntil) return true;
      // The paginated loader can return partial data when its reader leaves.
      reports.delete(key);
      return false;
    })).then(entries => {
      if (reports.get(key) !== created) return undefined;
      created.expiresAt = Date.now() + reuseMs;
      const completed = [...reports].filter(([, item]) => item.expiresAt !== undefined);
      for (const [id] of completed.slice(0, Math.max(0, completed.length - maxCachedReports))) reports.delete(id);
      return entries;
    }, error => {
      if (reports.get(key) === created) reports.delete(key);
      throw error;
    });
    const created: ReportRequest = { result, readers: 0, idleUntil: 0 };
    reports.set(key, created);
    request = created;
  }

  const entry = request;
  entry.readers++;
  return {
    result: entry.result,
    release: () => {
      entry.readers--;
      if (!entry.readers) entry.idleUntil = Date.now() + handoffMs;
    },
  };
}
