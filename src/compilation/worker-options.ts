import { localSourceDigest, type LocalCompileWorkerOptions } from 'reactive-md';
import { RECENT_DOCUMENTS } from './recent-documents';

type Asset = { url: string; source: string; integrity: string };
declare const __RMD_PRECOMPILED__: Record<string, Asset>;
const manifest = typeof __RMD_PRECOMPILED__ === 'undefined' ? undefined : __RMD_PRECOMPILED__;

async function fetchAsset(asset: Asset, signal: AbortSignal) {
  // No URLs from documents. Verify the complete artifact against the trusted
  // build before the engine checks the exact source, options and contracts.
  const response = await fetch(import.meta.env.BASE_URL + asset.url, {
    integrity: asset.integrity, signal: AbortSignal.any([signal, AbortSignal.timeout(1500)]),
  });
  if (response.ok) return response.text();
}

// Accept one build-owned example ID before the first ordinary request. This
// only overlaps I/O. It cannot compile, set a revision, or publish a result.
let early: { asset: Asset; control: AbortController; text: Promise<string | undefined> } | undefined;
if (manifest) self.addEventListener('message', (event: MessageEvent) => {
  const id = event.data?.prefetchExample;
  if (typeof id !== 'string') return;
  event.stopImmediatePropagation();
  if (!Object.hasOwn(manifest, id)) return;
  const asset = manifest[id];
  const control = new AbortController();
  early = { asset, control, text: fetchAsset(asset, control.signal).catch(() => undefined) };
}, { once: true });

export const workerOptions: LocalCompileWorkerOptions = {
  maxDocuments: RECENT_DOCUMENTS,
  loadPrecompiled: manifest && (async (id, source, signal) => {
    const asset = id && manifest[id];
    const cached = early;
    early = undefined;
    const matches = asset && asset.source === localSourceDigest(source);
    if (cached) {
      if (!matches || cached.asset !== asset || signal.aborted) cached.control.abort();
      else {
        const abort = () => cached.control.abort();
        signal.addEventListener('abort', abort, { once: true });
        try { return await cached.text; }
        finally { signal.removeEventListener('abort', abort); }
      }
    }
    if (asset && matches) return fetchAsset(asset, signal);
  }),
};
