import { RECOVERY_KEY, type RecoveryRecord } from './autosave';
import type { SiteProject } from './schema';
import { validateProject } from './validation';

export type Snapshot = RecoveryRecord & { revision: string };
const conflict = 'Recovery changed in another tab. Save your project separately before reloading.';

function check(value: Snapshot, id: string, writing = false) {
  if (value?.version !== 1 || typeof value.revision !== 'string' ||
      !Number.isFinite(Date.parse(value.savedAt)) || typeof value.baselineFingerprint !== 'string' ||
      value.project?.id !== id) {
    throw Error('Damaged recovery copy. Save your work to a file.');
  }
  const validation = validateProject(value.project);
  if (!validation.valid) {
    const issue = validation.errors[0];
    throw Error(writing ? 'Unsaved draft. ' + issue.path + ': ' + issue.message : 'Damaged recovery copy. Save your work to a file.');
  }
}

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('rhizomaybor.recovery', 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore('projects');
      request.result.createObjectStore('meta');
    };
    request.onblocked = () => { blocked = true; reject(Error('Close other editor versions and retry.')); };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result);
  });
}

function transaction<T>(db: IDBDatabase, mode: IDBTransactionMode,
  run: (store: IDBObjectStore, meta: IDBObjectStore, finish: (result: T) => void, fail: (error: unknown) => void) => void) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(['projects', 'meta'], mode);
    let result: T;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error ?? Error(conflict));
    try {
      run(tx.objectStore('projects'), tx.objectStore('meta'), value => { result = value; }, error => { tx.abort(); reject(error); });
    } catch (error) { tx.abort(); reject(error); }
  });
}

export async function recoveryCopies() {
  return navigator.locks.request('rhizomaybor.recovery.init', initialize);
}

async function initialize() {
  const db = await open();
  try {
    const migrated = await transaction<Snapshot | undefined>(db, 'readwrite', (store, meta, finish) => {
      const marker = meta.get(RECOVERY_KEY);
      marker.onsuccess = () => {
        if (marker.result === 1) return;
        try {
          if (marker.result !== undefined && typeof marker.result?.prepared !== 'string') throw Error('Unknown migration');
          const raw = localStorage.getItem(RECOVERY_KEY);
          if (raw !== null) {
            const row: Snapshot = { ...JSON.parse(raw), revision: marker.result?.prepared ?? crypto.randomUUID() };
            check(row, row.project.id);
            if (!marker.result) {
              store.add(row, row.project.id);
              meta.add({ prepared: row.revision }, RECOVERY_KEY);
            }
            finish(row);
          } else {
            if (marker.result) throw Error('Missing original recovery');
            meta.add(1, RECOVERY_KEY);
          }
        } catch { store.transaction.abort(); }
      };
    }).catch(error => {
      if (error.name === 'QuotaExceededError') throw error;
      throw Error('Cannot migrate recovery. Original retained. Save to a file.');
    });
    const rows = await transaction<Snapshot[]>(db, 'readonly', (store, _, finish) => {
      const keys = store.getAllKeys();
      const values = store.getAll();
      values.onsuccess = () => {
        try {
          values.result.forEach((value, i) => check(value, String(keys.result[i])));
          finish(values.result);
        } catch { store.transaction.abort(); }
      };
    });
    if (migrated && !rows.some(row => JSON.stringify(row) === JSON.stringify(migrated))) throw Error(conflict);
    if (migrated) await transaction<void>(db, 'readwrite', (store, meta, _finish, fail) => {
      const read = store.get(migrated.project.id);
      read.onsuccess = () => {
        try {
          if (JSON.stringify(read.result) !== JSON.stringify(migrated)) throw Error(conflict);
          meta.put(1, RECOVERY_KEY);
        } catch (error) { fail(error); }
      };
    });
    return rows.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } finally { db.close(); }
}

// One queue per editor, plus a transactional revision check across windows.
export class RecoverySession {
  private revisions = new Map<string, string>();
  private queue = Promise.resolve();

  accept(row: Snapshot) { this.revisions.set(row.project.id, row.revision); }

  save(project: SiteProject, baseline: SiteProject) {
    const row: Snapshot = {
      version: 1, revision: crypto.randomUUID(), savedAt: new Date().toISOString(),
      baselineFingerprint: JSON.stringify([baseline.id, baseline.updatedAt]), project,
    };
    return this.change(project.id, row);
  }

  remove(id: string, expected?: string) { return this.change(id, undefined, expected); }

  private change(id: string, row?: Snapshot, expected?: string) {
    const task = this.queue.then(async () => {
      const revision = expected ?? this.revisions.get(id);
      if (!revision && !row) return;
      if (row) check(row, id, true);
      const db = await open();
      try {
        await transaction<void>(db, 'readwrite', (store, meta, _finish, fail) => {
          const marker = meta.get(RECOVERY_KEY);
          marker.onsuccess = () => {
            if (marker.result && marker.result !== 1) fail(Error('Recovery verification pending'));
          };
          const current = store.get(id);
          current.onsuccess = () => {
            try {
              if (current.result !== undefined) check(current.result, id);
              if (current.result?.revision !== revision) throw Error(conflict);
              if (row) store.put(row, id);
              else store.delete(id);
            } catch (error) { fail(error); }
          };
        });
        const saved = await transaction<Snapshot | undefined>(db, 'readonly', (store, _, finish) => {
          const read = store.get(id);
          read.onsuccess = () => finish(read.result);
        });
        if (JSON.stringify(saved) !== JSON.stringify(row)) throw Error(conflict);
        if (row) this.accept(row);
        else this.revisions.delete(id);
      } finally { db.close(); }
    });
    this.queue = task.catch(() => {});
    return task;
  }
}
