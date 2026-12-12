import { localSourceDigest, startLocalCompileWorker } from 'reactive-md';

declare const __RMD_PRECOMPILED__: Record<string, { url: string; source: string; integrity: string }>;
const manifest = typeof __RMD_PRECOMPILED__ === 'undefined' ? undefined : __RMD_PRECOMPILED__;

startLocalCompileWorker(undefined, {
  maxDocuments: 1,
  loadPrecompiled: manifest && (async (id, source, signal) => {
    const asset = id && manifest[id];
    if (!asset || asset.source !== localSourceDigest(source)) return;
    // No URLs from documents. Verify the complete artifact against the trusted
    // build before the engine checks the exact source, options and contracts.
    const response = await fetch(import.meta.env.BASE_URL + asset.url, {
      integrity: asset.integrity, signal: AbortSignal.any([signal, AbortSignal.timeout(1500)]),
    });
    if (response.ok) return response.text();
  }),
});
