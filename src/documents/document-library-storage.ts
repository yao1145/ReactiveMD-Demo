import { parseLibraryText, serializeLibrary, type LibraryLoadResult, type LibraryState } from './document-library-codec';
import { applyLibraryChange, type LibraryChange } from './document-library-merge';

export const LIBRARY_STORAGE_KEY = 'reactive-md:documents:v1';
const JOURNAL_PREFIX = `${LIBRARY_STORAGE_KEY}:write:`;

export interface LibraryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  readonly length?: number;
  key?(index: number): string | null;
  removeItem?(key: string): void;
}

export type ScheduleCompaction = (compact: () => void) => void;

interface JournalEntry {
  clock: number;
  change: LibraryChange;
}

function readCheckpoint(text: string | null): { clock: number; applied: Set<string> } {
  try {
    const checkpoint = text ? JSON.parse(text)?.checkpoint : null;
    return {
      clock: Number.isSafeInteger(checkpoint?.clock) ? checkpoint.clock : 0,
      applied: new Set(Array.isArray(checkpoint?.applied) ? checkpoint.applied : []),
    };
  } catch {
    return { clock: 0, applied: new Set() };
  }
}

function readJournal(storage: LibraryStorage): Map<string, JournalEntry> {
  const entries = new Map<string, JournalEntry>();
  if (!storage.key) return entries;
  for (let index = 0; index < (storage.length ?? 0); index += 1) {
    const key = storage.key(index);
    if (!key?.startsWith(JOURNAL_PREFIX)) continue;
    try {
      const text = storage.getItem(key);
      const entry = text ? JSON.parse(text) as JournalEntry : null;
      if (entry && Number.isSafeInteger(entry.clock) && Array.isArray(entry.change?.documents)
        && Array.isArray(entry.change?.folders)) entries.set(key.slice(JOURNAL_PREFIX.length), entry);
    } catch {
      // One interrupted or corrupt journal record must not hide existing drafts.
    }
  }
  return entries;
}

function read(storage: LibraryStorage, now: number) {
  // Read before and after enumeration so a simultaneous checkpoint cannot hide writes.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const text = storage.getItem(LIBRARY_STORAGE_KEY);
    const entries = readJournal(storage);
    if (text !== storage.getItem(LIBRARY_STORAGE_KEY)) continue;
    const checkpoint = readCheckpoint(text);
    const loaded = parseLibraryText(text, now);
    let state: LibraryState = loaded;
    let clock = checkpoint.clock;
    const pending = [...entries].filter(([id]) => !checkpoint.applied.has(id))
      .sort(([idA, a], [idB, b]) => a.clock - b.clock || idA.localeCompare(idB));
    for (const [id, entry] of pending) {
      state = applyLibraryChange(state, entry.change, id).state;
      clock = Math.max(clock, entry.clock);
    }
    return { state: { ...state, problem: loaded.problem }, clock, entries, pending };
  }
  throw new Error('The library was modified while reading its checkpoint');
}

export function loadLibrary(storage: LibraryStorage, now: number): LibraryLoadResult {
  return read(storage, now).state;
}

function compact(storage: LibraryStorage, now: number) {
  const { state, clock, entries, pending } = read(storage, now);
  if (pending.length > 0) {
    const snapshot = JSON.parse(serializeLibrary(state));
    const checkpoint = { clock, applied: [...entries.keys()] };
    storage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify({ ...snapshot, checkpoint }));
  }
  for (const id of entries.keys()) storage.removeItem?.(`${JOURNAL_PREFIX}${id}`);
}

export function persistLibraryChange(
  storage: LibraryStorage,
  change: LibraryChange,
  changeId: string,
  now: number,
  scheduleCompaction?: ScheduleCompaction,
) {
  const latest = read(storage, now);
  const merged = applyLibraryChange(latest.state, change, changeId);
  if (storage.key && storage.removeItem) {
    // Each write has its own key. This also saves synchronously during pagehide.
    const entry: JournalEntry = { clock: latest.clock + 1, change };
    storage.setItem(`${JOURNAL_PREFIX}${changeId}`, JSON.stringify(entry));
    try {
      scheduleCompaction?.(() => {
        try { compact(storage, now); } catch { /* The journal still holds the draft. */ }
      });
    } catch { /* The write is durable even if a checkpoint cannot be scheduled. */ }
  } else {
    storage.setItem(LIBRARY_STORAGE_KEY, serializeLibrary(merged.state));
  }
  return merged;
}

export function scheduleBrowserLibraryCompaction(compactLibrary: () => void): void {
  // Only checkpoint writers need the lock. Editors append independent records.
  const locks = globalThis.navigator?.locks;
  if (locks) {
    void locks.request(LIBRARY_STORAGE_KEY, compactLibrary).catch(() => {});
    return;
  }
  void scheduleIndexedDbCompaction(compactLibrary).catch(() => {});
}

let checkpointDatabase: Promise<IDBDatabase> | undefined;

async function scheduleIndexedDbCompaction(compactLibrary: () => void): Promise<void> {
  checkpointDatabase ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('reactive-md-document-library', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('checkpoint'); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    checkpointDatabase = undefined;
    throw error;
  });
  const database = await checkpointDatabase;
  // Read/write transactions on one store serialize across tabs as well.
  const transaction = database.transaction('checkpoint', 'readwrite');
  transaction.objectStore('checkpoint').get(LIBRARY_STORAGE_KEY).onsuccess = compactLibrary;
}
