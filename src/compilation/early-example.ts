// Keep this entry independent of React, extension registries and the compiler.
// Only bundled assets can be prefetched. App resolves the authoritative route,
// any newer saved draft, capability grants and live state at the normal time.
const sources = import.meta.glob<string>('../../content/examples/*/*/*.reactive.md', {
  query: '?raw',
  import: 'default',
});

let loaded: { id: string; language: string; source: string } | undefined;

export function earlyExampleSource(id: string, language: string): string | null {
  return loaded?.id === id && loaded.language === language ? loaded.source : null;
}

export function prefetchExample(worker?: Worker): void {
  if (!import.meta.env.PROD) return;
  try {
    const requested = new URLSearchParams(location.search).get('example');
    if (!requested && localStorage.getItem('reactive-md:documents:mode') === 'documents') return;
    const id = requested || localStorage.getItem('reactive-md:selection') || 'welcome';
    if (!/^[a-z0-9-]+$/.test(id)) return;
    const language = localStorage.getItem('reactive-md:language') === 'zh' ? 'zh' : 'en';
    if (localStorage.getItem('reactive-md:local:source:' + language + ':' + id) !== null
      || (language === 'en' && localStorage.getItem('reactive-md:local:source:' + id) !== null)) return;
    const path = Object.keys(sources).find(file => file.endsWith('/' + id + '/' + language + '.reactive.md'));
    if (!path) return;
    void sources[path]().then(source => {
      loaded = { id, language, source: source.replace(/\r\n?/g, '\n') };
    }).catch(() => { /* App handles missing example assets on the normal route. */ });
    worker?.postMessage({ prefetchExample: 'example:' + id + ':' + language });
  } catch {
    // Private browsing or unavailable storage: let App load the selection.
  }
}
