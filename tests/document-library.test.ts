import { describe, expect, it } from 'vitest';
import {
  DocumentLibrary,
  LIBRARY_STORAGE_KEY,
  documentFileStem,
  normalizeDocumentName,
  uniqueDocumentName,
  type LibraryStorage,
} from '../src/documents/document-library';
import { parseLibraryText } from '../src/documents/document-library-codec';

class MemoryStorage implements LibraryStorage {
  readonly values = new Map<string, string>();
  failReads = false;
  failWrites = false;

  getItem(key: string): string | null {
    if (this.failReads) throw new Error('read blocked');
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error('quota exceeded');
    this.values.set(key, value);
  }
}

class JournalStorage extends MemoryStorage {
  beforeWrite?: () => void;
  afterWrite?: () => void;

  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }

  override setItem(key: string, value: string) {
    this.beforeWrite?.();
    super.setItem(key, value);
    this.afterWrite?.();
  }
}

function manualTimers() {
  let callback: (() => void) | null = null;
  return {
    setTimer(next: () => void, _delay: number): ReturnType<typeof setTimeout> {
      callback = next;
      return 0 as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer(_handle: ReturnType<typeof setTimeout>): void {
      callback = null;
    },
    run(): void {
      const pending = callback;
      callback = null;
      pending?.();
    },
    get pending(): boolean {
      return callback !== null;
    },
  };
}

function setup(options: { storage?: MemoryStorage; now?: number } = {}) {
  const storage = options.storage ?? new MemoryStorage();
  const timers = manualTimers();
  let clock = options.now ?? 1_000;
  let nextId = 0;
  const library = new DocumentLibrary({
    storage: () => storage,
    now: () => clock,
    createId: () => `doc-${++nextId}`,
    saveDelay: 10,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });
  return {
    library,
    storage,
    timers,
    setClock(value: number) { clock = value; },
  };
}

function reopen(storage: MemoryStorage) {
  return new DocumentLibrary({
    storage: () => storage,
    now: () => 9_000,
    createId: () => 'unused',
  });
}

describe('document library persistence', () => {
  it('saves a document and reopens it with the same id, name and source', () => {
    const { library, storage, timers } = setup();
    const created = library.createDocument({ name: 'Project notes', source: '# Notes' });
    expect(created).not.toBeNull();
    const id = created!.id;
    expect(library.getSnapshot().selectedId).toBe(id);
    expect(library.getSnapshot().saveStatus).toBe('saved');
    expect(storage.values.has(LIBRARY_STORAGE_KEY)).toBe(true);

    library.updateSource(id, '# Notes\n\nEdited');
    expect(library.getSnapshot().saveStatus).toBe('saving');
    expect(timers.pending).toBe(true);
    timers.run();
    expect(library.getSnapshot().saveStatus).toBe('saved');

    const reopened = reopen(storage);
    expect(reopened.getSnapshot().selectedId).toBe(id);
    expect(reopened.getSnapshot().documents).toEqual([
      expect.objectContaining({ id, name: 'Project notes', source: '# Notes\n\nEdited' }),
    ]);
  });

  it('flushes the latest edit before switching documents', () => {
    const { library, storage, timers } = setup();
    const first = library.createDocument({ name: 'First', source: 'one' })!;
    const second = library.createDocument({ name: 'Second', source: 'two' })!;
    expect(library.select(first.id)).not.toBeNull();

    library.updateSource(first.id, 'one edited');
    expect(timers.pending).toBe(true);

    library.select(second.id);
    expect(timers.pending).toBe(false);

    const reopened = reopen(storage);
    expect(reopened.getSnapshot().documents.find((item) => item.id === first.id)?.source)
      .toBe('one edited');
    expect(reopened.getSnapshot().selectedId).toBe(second.id);
  });

  it('keeps a duplicate independent from the original', () => {
    const { library } = setup();
    const original = library.createDocument({ name: 'Original', source: 'shared' })!;
    const copy = library.duplicate(original.id, 'Original copy');
    expect(copy).not.toBeNull();
    expect(copy!.id).not.toBe(original.id);
    expect(library.getSnapshot().selectedId).toBe(copy!.id);

    library.updateSource(copy!.id, 'changed');
    const snapshot = library.getSnapshot();
    expect(snapshot.documents.find((item) => item.id === original.id)?.source).toBe('shared');
    expect(snapshot.documents.find((item) => item.id === copy!.id)?.source).toBe('changed');
  });

  it('renames without changing the source or the stable id', () => {
    const { library } = setup();
    const created = library.createDocument({ name: 'Before', source: 'body' })!;
    expect(library.rename(created.id, '  After  ')).toBe(true);
    const document = library.getSnapshot().documents.find((item) => item.id === created.id);
    expect(document).toMatchObject({ id: created.id, name: 'After', source: 'body' });
    expect(library.rename(created.id, '   ')).toBe(false);
  });

  it('deletes a document and selects the next one in list order', () => {
    const { library, storage } = setup();
    const first = library.createDocument({ name: 'First', source: 'one' })!;
    const second = library.createDocument({ name: 'Second', source: 'two' })!;
    const third = library.createDocument({ name: 'Third', source: 'three' })!;
    library.select(second.id);

    expect(library.remove(second.id)).toBe(true);
    expect(library.getSnapshot().documents.map((item) => item.name)).toEqual(['First', 'Third']);
    expect(library.getSnapshot().selectedId).toBe(third.id);
    expect(reopen(storage).getSnapshot().documents.map((item) => item.name)).toEqual(['First', 'Third']);

    // Deleting an unselected document keeps the current selection.
    expect(library.remove(first.id)).toBe(true);
    expect(library.getSnapshot().selectedId).toBe(third.id);

    // Deleting the last document leaves an empty library.
    expect(library.remove(third.id)).toBe(true);
    expect(library.getSnapshot().documents).toEqual([]);
    expect(library.getSnapshot().selectedId).toBeNull();
    expect(library.remove('missing')).toBe(false);
  });
});

describe('concurrent document saves', () => {
  it('keeps edits to separate documents from two already-open libraries', () => {
    const { library, storage } = setup();
    const first = library.createDocument({ name: 'First', source: 'one' })!;
    const second = library.createDocument({ name: 'Second', source: 'two' })!;
    const other = reopen(storage);

    library.updateSource(first.id, 'first tab');
    other.updateSource(second.id, 'second tab');
    expect(library.flush()).toBe(true);
    expect(other.flush()).toBe(true);

    const saved = reopen(storage);
    expect(saved.getDocument(first.id)?.source).toBe('first tab');
    expect(saved.getDocument(second.id)?.source).toBe('second tab');
  });

  it('preserves simultaneous edits to the same document as separate drafts', () => {
    const { library, storage } = setup();
    const original = library.createDocument({ name: 'Draft', source: 'original' })!;
    const other = reopen(storage);

    library.updateSource(original.id, 'first edit');
    other.updateSource(original.id, 'second edit');
    expect(library.flush()).toBe(true);
    expect(other.flush()).toBe(true);

    const copy = other.getSnapshot().documents.find(document => document.id !== original.id)!;
    expect(copy).toMatchObject({ source: 'second edit' });
    expect(copy.name).toContain('Draft');
    expect(other.getSnapshot().selectedId).toBe(copy.id);
    other.updateSource(copy.id, 'second edit continued');
    expect(other.flush()).toBe(true);

    const saved = reopen(storage);
    expect(saved.getDocument(original.id)?.source).toBe('first edit');
    expect(saved.getDocument(copy.id)?.source).toBe('second edit continued');
  });

  it.each(['edit', 'delete'])('preserves an edited copy when a permanent delete follows or precedes the save (%s first)', first => {
    const { library, storage } = setup();
    const original = library.createDocument({ name: 'Draft', source: 'original' })!;
    const other = reopen(storage);

    library.updateSource(original.id, 'changed concurrently');
    if (first === 'edit') expect(library.flush()).toBe(true);
    expect(other.deleteDocument(original.id)).toBe(true);
    if (first === 'delete') expect(library.flush()).toBe(true);

    const saved = reopen(storage);
    expect(saved.getDocument(original.id)).toBeNull();
    expect(saved.getSnapshot().documents).toEqual([
      expect.objectContaining({ source: 'changed concurrently' }),
    ]);
  });

  it('merges a rename and a source edit to the same document', () => {
    const { library, storage } = setup();
    const original = library.createDocument({ name: 'Draft', source: 'original' })!;
    const other = reopen(storage);

    library.rename(original.id, 'New name');
    other.updateSource(original.id, 'new source');
    expect(library.flush()).toBe(true);
    expect(other.flush()).toBe(true);

    const saved = reopen(storage);
    expect(saved.getSnapshot().documents).toEqual([
      expect.objectContaining({ id: original.id, name: 'New name', source: 'new source' }),
    ]);
  });

  it('recovers two writes that overlap and were left uncheckpointed at page close', () => {
    const storage = new JournalStorage();
    const { library } = setup({ storage });
    const first = library.createDocument({ name: 'First', source: 'one' })!;
    const second = library.createDocument({ name: 'Second', source: 'two' })!;
    const other = reopen(storage);

    library.updateSource(first.id, 'first tab');
    other.updateSource(second.id, 'second tab');
    storage.beforeWrite = () => {
      storage.beforeWrite = undefined;
      expect(other.flush()).toBe(true);
    };
    expect(library.flush()).toBe(true);
    library.dispose();
    other.dispose();

    const saved = reopen(storage);
    expect(saved.getDocument(first.id)?.source).toBe('first tab');
    expect(saved.getDocument(second.id)?.source).toBe('second tab');
  });

  it('reopens a conflict exactly once while its checkpoint and journal coexist', () => {
    const storage = new JournalStorage();
    const compactions: Array<() => void> = [];
    const library = new DocumentLibrary({ storage: () => storage, scheduleCompaction: compact => compactions.push(compact) });
    const original = library.createDocument({ name: 'Draft', source: 'original' })!;
    const other = reopen(storage);
    library.updateSource(original.id, 'first tab');
    other.updateSource(original.id, 'second tab');
    expect(library.flush()).toBe(true);
    expect(other.flush()).toBe(true);
    const expected = ['first tab', 'second tab'];

    storage.afterWrite = () => {
      const reopeningDuringCompaction = reopen(storage).getSnapshot().documents;
      expect(reopeningDuringCompaction.map(document => document.source)).toEqual(expected);
    };
    for (const compact of compactions) compact();
    expect(reopen(storage).getSnapshot().documents.map(document => document.source)).toEqual(expected);
    expect([...storage.values.keys()]).toEqual([LIBRARY_STORAGE_KEY]);
  });
});

describe('document library recovery', () => {
  it('drops corrupted entries but keeps the valid remainder', () => {
    const storage = new MemoryStorage();
    storage.values.set(LIBRARY_STORAGE_KEY, JSON.stringify({
      version: 1,
      selectedId: 'missing',
      documents: [
        { id: 'valid', name: ' Valid name ', source: 'ok', createdAt: 1, updatedAt: 2 },
        { id: 'valid', name: 'Duplicate id', source: 'dropped' },
        { id: '', name: 'No id', source: 'dropped' },
        { id: 'blank', name: '   ', source: 'dropped' },
        { id: 'source-less', name: 'No source' },
        null,
      ],
    }));
    const library = new DocumentLibrary({ storage: () => storage, now: () => 50, createId: () => 'new' });
    const snapshot = library.getSnapshot();
    expect(snapshot.documents).toEqual([
      { id: 'valid', name: 'Valid name', source: 'ok', folderId: null, trashedAt: null, createdAt: 1, updatedAt: 2 },
    ]);
    expect(snapshot.selectedId).toBe('valid');
    expect(snapshot.problem).toBe('corrupt');
    expect(snapshot.saveStatus).toBe('saved');
  });

  it('starts empty when the stored JSON is unreadable', () => {
    const storage = new MemoryStorage();
    storage.values.set(LIBRARY_STORAGE_KEY, '{not json');
    const library = new DocumentLibrary({ storage: () => storage, now: () => 0, createId: () => 'doc' });
    expect(library.getSnapshot().documents).toEqual([]);
    expect(library.getSnapshot().selectedId).toBeNull();
    expect(library.getSnapshot().problem).toBe('corrupt');
  });

  it('rejects an unknown envelope version instead of guessing', () => {
    const storage = new MemoryStorage();
    storage.values.set(LIBRARY_STORAGE_KEY, JSON.stringify({
      version: 99,
      selectedId: null,
      documents: [{ id: 'kept', name: 'Kept', source: 'x' }],
    }));
    const library = new DocumentLibrary({ storage: () => storage, now: () => 0, createId: () => 'doc' });
    expect(library.getSnapshot().documents).toEqual([]);
    expect(library.getSnapshot().problem).toBe('corrupt');
    expect(parseLibraryText(storage.getItem(LIBRARY_STORAGE_KEY)).problem).toBe('corrupt');
  });
});

describe('document library storage failures', () => {
  it('keeps the library in memory after a failed write and recovers on retry', () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const { library } = setup({ storage });
    const created = library.createDocument({ name: 'Kept', source: 'draft' });
    expect(created).not.toBeNull();
    expect(library.getSnapshot().saveStatus).toBe('failed');
    expect(library.getSnapshot().documents).toHaveLength(1);
    expect(storage.values.size).toBe(0);

    storage.failWrites = false;
    expect(library.retry()).toBe(true);
    expect(library.getSnapshot().saveStatus).toBe('saved');
    const reopened = reopen(storage);
    expect(reopened.getSnapshot().documents[0]).toMatchObject({ name: 'Kept', source: 'draft' });
  });

  it('never reports saved when the storage backend is blocked', () => {
    const library = new DocumentLibrary({
      storage: () => { throw new Error('blocked'); },
      now: () => 0,
      createId: () => 'doc',
    });
    expect(library.getSnapshot().problem).toBe('unavailable');
    expect(library.getSnapshot().saveStatus).toBe('failed');
    const created = library.createDocument({ name: 'In memory', source: 'text' });
    expect(created).not.toBeNull();
    expect(library.getSnapshot().documents[0]).toMatchObject({ name: 'In memory', source: 'text' });
    expect(library.getSnapshot().saveStatus).toBe('failed');
    expect(library.retry()).toBe(false);
  });

  it('does not treat a blocked read as an empty saved library', () => {
    const storage = new MemoryStorage();
    storage.failReads = true;
    const library = new DocumentLibrary({ storage: () => storage, now: () => 0, createId: () => 'doc' });
    expect(library.getSnapshot().problem).toBe('unavailable');
    expect(library.getSnapshot().saveStatus).toBe('failed');
  });
});

describe('document library naming', () => {  it('normalizes names and rejects empty ones', () => {
    expect(normalizeDocumentName('   ')).toBeNull();
    expect(normalizeDocumentName('  Project   notes  ')).toBe('Project notes');
    expect(normalizeDocumentName('x'.repeat(200))).toHaveLength(80);
  });

  it('makes duplicated names unique', () => {
    expect(uniqueDocumentName([], 'Notes')).toBe('Notes');
    expect(uniqueDocumentName(['Notes'], 'Notes')).toBe('Notes (2)');
    expect(uniqueDocumentName(['Notes', 'Notes (2)'], 'Notes')).toBe('Notes (3)');
  });

  it('derives a safe export stem while keeping the document language', () => {
    expect(documentFileStem('Quarter/Plan: Q1?')).toBe('Quarter-Plan- Q1');
    expect(documentFileStem('季度计划')).toBe('季度计划');
    expect(documentFileStem('   ')).toBe('document');
  });
});

describe('document library folders and trash', () => {
  it('creates nested folders, moves documents and makes sibling names unique', () => {
    const { library, storage } = setup();
    const folder = library.createFolder({ name: 'Projects' })!;
    expect(folder.parentId).toBeNull();
    const child = library.createFolder({ name: 'Nested', parentId: folder.id })!;
    expect(child.parentId).toBe(folder.id);
    expect(library.createFolder({ name: 'Projects' })!.name).toBe('Projects (2)');

    const document = library.createDocument({ name: 'Plan', source: 'body', folderId: child.id })!;
    expect(document.folderId).toBe(child.id);
    expect(library.getSnapshot().documents[0].folderId).toBe(child.id);

    expect(library.moveDocument(document.id, folder.id)).toBe(true);
    expect(library.getSnapshot().documents[0].folderId).toBe(folder.id);
    expect(library.moveDocument(document.id, 'missing')).toBe(false);

    const reopened = reopen(storage);
    expect(reopened.getSnapshot().folders.map(item => item.name).sort()).toEqual(['Nested', 'Projects', 'Projects (2)']);
    expect(reopened.getSnapshot().documents[0].folderId).toBe(folder.id);
  });

  it('trashes and restores documents without losing their folder', () => {
    const { library } = setup();
    const folder = library.createFolder({ name: 'Work' })!;
    const first = library.createDocument({ name: 'First', source: 'one', folderId: folder.id })!;
    const second = library.createDocument({ name: 'Second', source: 'two' })!;
    expect(library.getSnapshot().selectedId).toBe(second.id);

    expect(library.trashDocument(first.id)).toBe(true);
    expect(library.getSnapshot().documents.find(item => item.id === first.id)?.trashedAt).not.toBeNull();
    expect(library.restoreDocument(first.id)).toBe(true);
    expect(library.getSnapshot().documents.find(item => item.id === first.id)).toMatchObject({
      folderId: folder.id,
      trashedAt: null,
    });
  });

  it('hides a trashed folder subtree and restores it as a unit', () => {
    const { library } = setup();
    const folder = library.createFolder({ name: 'Work' })!;
    const child = library.createFolder({ name: 'Child', parentId: folder.id })!;
    const document = library.createDocument({ name: 'Inside', source: 'body', folderId: child.id })!;
    library.select(document.id);

    expect(library.trashFolder(folder.id)).toBe(true);
    expect(library.getSnapshot().selectedId).not.toBe(document.id);
    expect(library.getSnapshot().folders.find(item => item.id === folder.id)?.trashedAt).not.toBeNull();

    expect(library.restoreFolder(folder.id)).toBe(true);
    expect(library.getSnapshot().folders.find(item => item.id === folder.id)?.trashedAt).toBeNull();
    expect(library.getSnapshot().documents.find(item => item.id === document.id)?.folderId).toBe(child.id);
  });

  it('deletes a folder recursively and empties the trash', () => {
    const { library } = setup();
    const folder = library.createFolder({ name: 'Work' })!;
    const child = library.createFolder({ name: 'Child', parentId: folder.id })!;
    library.createDocument({ name: 'Inside', source: 'body', folderId: child.id });
    const rootDocument = library.createDocument({ name: 'Root', source: 'root' })!;

    expect(library.deleteFolder(folder.id)).toBe(true);
    expect(library.getSnapshot().folders).toEqual([]);
    expect(library.getSnapshot().documents.map(item => item.name)).toEqual(['Root']);
    expect(library.getSnapshot().selectedId).toBe(rootDocument.id);

    const trashed = library.createDocument({ name: 'Trashed', source: 'x' })!;
    library.trashDocument(trashed.id);
    expect(library.emptyTrash()).toBe(true);
    expect(library.getSnapshot().documents.map(item => item.name)).toEqual(['Root']);
    expect(library.emptyTrash()).toBe(false);
  });

  it('migrates a version 1 library into the root without folders or trash', () => {
    const storage = new MemoryStorage();
    storage.values.set(LIBRARY_STORAGE_KEY, JSON.stringify({
      version: 1,
      selectedId: 'old',
      documents: [{ id: 'old', name: 'Old', source: 'body', createdAt: 1, updatedAt: 2 }],
    }));
    const library = new DocumentLibrary({ storage: () => storage, now: () => 0, createId: () => 'new' });
    const snapshot = library.getSnapshot();
    expect(snapshot.problem).toBeNull();
    expect(snapshot.folders).toEqual([]);
    expect(snapshot.documents).toEqual([
      { id: 'old', name: 'Old', source: 'body', folderId: null, trashedAt: null, createdAt: 1, updatedAt: 2 },
    ]);
    expect(snapshot.selectedId).toBe('old');
  });
});
