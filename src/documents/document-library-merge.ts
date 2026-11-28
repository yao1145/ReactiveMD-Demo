import {
  activeDocuments,
  documentInTrash,
  MAX_DOCUMENT_NAME_LENGTH,
  readStoredLibrary,
  LIBRARY_VERSION,
  type LibraryDocument,
  type LibraryFolder,
  type LibraryState,
} from './document-library-codec';

interface Change<T> {
  before?: T;
  after?: T;
}

export interface LibraryChange {
  documents: Change<LibraryDocument>[];
  folders: Change<LibraryFolder>[];
  selectedId?: string | null;
}

function changes<T extends { id: string }>(before: readonly T[], after: readonly T[]): Change<T>[] {
  const next = new Map(after.map(item => [item.id, item]));
  const result: Change<T>[] = [];
  for (const item of before) {
    const updated = next.get(item.id);
    if (updated !== item) result.push({ before: item, after: updated });
    next.delete(item.id);
  }
  for (const item of next.values()) result.push({ after: item });
  return result;
}

export function makeLibraryChange(before: LibraryState, after: LibraryState): LibraryChange {
  const change: LibraryChange = {
    documents: changes(before.documents, after.documents),
    folders: changes(before.folders, after.folders),
  };
  if (before.selectedId !== after.selectedId) change.selectedId = after.selectedId;
  return change;
}

function folderWasRemoved(folder: LibraryFolder, folders: ReadonlyMap<string, LibraryFolder>): boolean {
  return folder.parentId !== null && !folders.has(folder.parentId);
}

/** Rebase the edited fields on the latest library and preserve conflicting sources. */
export function applyLibraryChange(state: LibraryState, change: LibraryChange, changeId: string) {
  const folders = new Map(state.folders.map(folder => [folder.id, folder]));
  for (const { before, after } of change.folders) {
    const current = before && folders.get(before.id);
    if (!after) {
      if (before) folders.delete(before.id);
    } else if (!before) {
      folders.set(after.id, after);
    } else if (current) {
      folders.set(after.id, {
        ...current,
        name: after.name === before.name ? current.name : after.name,
        parentId: after.parentId === before.parentId ? current.parentId : after.parentId,
        trashedAt: after.trashedAt === before.trashedAt ? current.trashedAt : after.trashedAt,
        updatedAt: Math.max(current.updatedAt, after.updatedAt),
      });
    }
  }

  const documents = new Map(state.documents.map(document => [document.id, document]));
  const conflictCopies = new Map<string, string>();
  const saveConflict = (document: LibraryDocument) => {
    const suffix = ' (conflict copy)';
    const id = `conflict-${changeId}-${conflictCopies.size}`;
    const name = `${document.name.slice(0, MAX_DOCUMENT_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
    documents.set(id, { ...document, id, name, folderId: null, trashedAt: null });
    conflictCopies.set(document.id, id);
  };

  for (const { before, after } of change.documents) {
    const current = before && documents.get(before.id);
    if (!after) {
      if (current && current.source !== before?.source) saveConflict(current);
      if (before) documents.delete(before.id);
      continue;
    }
    if (!before) {
      const existing = documents.get(after.id);
      if (existing && existing.source !== after.source) saveConflict(after);
      else documents.set(after.id, after);
      continue;
    }
    const changedSource = after.source !== before.source;
    if (!current) {
      if (changedSource) saveConflict(after);
      continue;
    }
    const trashedElsewhere = changedSource && before.trashedAt === null && current.trashedAt !== null;
    const changedElsewhere = current.source !== before.source && current.source !== after.source;
    if (trashedElsewhere || (changedSource && changedElsewhere)) {
      saveConflict(after);
      continue;
    }
    if (after.trashedAt !== null && before.trashedAt === null && changedElsewhere) saveConflict(current);
    documents.set(after.id, {
      ...current,
      name: after.name === before.name ? current.name : after.name,
      source: changedSource ? after.source : current.source,
      folderId: after.folderId === before.folderId ? current.folderId : after.folderId,
      trashedAt: after.trashedAt === before.trashedAt ? current.trashedAt : after.trashedAt,
      updatedAt: Math.max(current.updatedAt, after.updatedAt),
    });
  }

  // A concurrent move may have lost its destination or formed a folder cycle.
  const requestedId = change.selectedId === undefined ? state.selectedId : change.selectedId;
  const selectedId = requestedId ? conflictCopies.get(requestedId) ?? requestedId : null;
  const folderList = [...folders.values()];
  const documentList = [...documents.values()];
  const hasMissingFolder = folderList.some(folder => folderWasRemoved(folder, folders))
    || documentList.some(document => document.folderId && !folders.has(document.folderId));
  const changedHierarchy = change.folders.some(({ before, after }) => before?.parentId !== after?.parentId);
  const merged: LibraryState = { folders: folderList, documents: documentList, selectedId };
  if (hasMissingFolder || changedHierarchy) {
    const validated = readStoredLibrary({ ...merged, version: LIBRARY_VERSION });
    return { state: validated, conflictCopies };
  }

  const selected = selectedId ? documents.get(selectedId) : undefined;
  if (!selected || documentInTrash(selected, folderList)) {
    merged.selectedId = activeDocuments(merged)[0]?.id ?? null;
  }
  return { state: merged, conflictCopies };
}
