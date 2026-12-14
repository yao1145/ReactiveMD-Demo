// Present only in a local benchmark with VITE_PREVIEW_PROBE=1.
// Normal production builds remove both invocations at compile time.
interface Window {
  __rmdPreviewProbe?: (stage: 'accepted' | 'committed', source: string, detail: unknown) => void;
}
