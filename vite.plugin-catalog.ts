import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const specifier = 'virtual:plugin-catalog/packages';
const names = ['reactive-md', 'reactive-md-discount-selector', 'reactive-md-sci-fi-theme',
  'reactive-md-game-2048-package', 'reactive-md-tetris-package', 'react', 'react-dom', 'vite'];

export interface InstalledPackage {
  name: string;
  version: string;
  license: string;
  peers: Record<string, string>;
  installed: string | null;
  archive: string | null;
  issue?: 'missing' | 'integrity' | 'archive';
}

function json(file: string) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** Export selected metadata only. The site never serves a private npm tarball. */
export function catalogPackages(root: string): Record<string, InstalledPackage> {
  const { packages } = json(join(root, 'package-lock.json'));
  const rows: Record<string, InstalledPackage> = {};
  for (const name of names) {
    const entry = packages['node_modules/' + name];
    if (!entry) continue;
    const archive = /^file:vendor\/([a-z0-9.-]+\.tgz)$/.exec(entry.resolved)?.[1] ?? null;
    const row: InstalledPackage = rows[name] = {
      name, version: entry.version, license: entry.license, peers: entry.peerDependencies ?? {},
      installed: null, archive,
    };
    try {
      const info = json(join(root, 'node_modules', name, 'package.json'));
      if (info.name !== name) row.issue = 'missing';
      else row.installed = info.version;
    } catch { row.issue = 'missing'; }
    if (archive) {
      try {
        const bytes = readFileSync(join(root, 'vendor', archive));
        const sha = createHash('sha256').update(bytes).digest('hex');
        const sri = 'sha512-' + createHash('sha512').update(bytes).digest('base64');
        if (!archive.endsWith('-' + sha.slice(0, 12) + '.tgz') || entry.integrity !== sri) row.issue = 'integrity';
      } catch { row.issue = 'archive'; }
    }
  }
  return rows;
}

export function pluginCatalog(): Plugin {
  let root: string;
  return {
    name: 'reactive-md-demo-plugin-catalog',
    configResolved(config) { root = config.root; },
    resolveId(id) { return id === specifier ? '\0' + specifier : null; },
    load(id) {
      if (id !== '\0' + specifier) return null;
      this.addWatchFile(join(root, 'package-lock.json'));
      const packages = catalogPackages(root);
      for (const item of Object.values(packages)) {
        if (item.archive) this.addWatchFile(join(root, 'vendor', item.archive));
      }
      return 'export default ' + JSON.stringify(packages) + ';';
    },
  };
}
