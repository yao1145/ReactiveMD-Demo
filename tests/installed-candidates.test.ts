import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const read = async (path: string) => JSON.parse(await readFile(new URL(path, root), 'utf8'));

it('uses one immutable engine for the editor, preview and four public-entry packages', async () => {
  const pkg = await read('package.json');
  const lock = (await read('package-lock.json')).packages;
  const installed = (await read('node_modules/.package-lock.json')).packages;
  const inventories = await Promise.all(['README.md', 'README-ch.md']
    .map(file => readFile(new URL('vendor/' + file, root), 'utf8')));
  const engine = await read('node_modules/reactive-md/package.json');
  const editor = await read('node_modules/reactive-md-editor/package.json');
  const engineSpec = pkg.dependencies['reactive-md'];
  const builtWith = editor.devDependencies['reactive-md'];
  if (engineSpec.startsWith('file:vendor/')) {
    expect(builtWith).toBe(engineSpec);
  } else {
    const digestPattern = new RegExp('reactive-md@' + engine.version.replaceAll('.', '\\.') + ' SHA-256: `([a-f0-9]{64})`');
    for (const inventory of inventories) {
      const digest = digestPattern.exec(inventory)?.[1];
      expect(digest).toBeDefined();
      expect(builtWith).toBe(`file:vendor/reactive-md-${engine.version}-${digest?.slice(0, 12)}.tgz`);
    }
  }
  expect(editor.peerDependencies['reactive-md']).toBe('^' + engine.version);

  for (const name of ['reactive-md', 'reactive-md-editor', 'reactive-md-game-2048-package',
    'reactive-md-tetris-package', 'reactive-md-sci-fi-theme', 'reactive-md-discount-selector']) {
    const section = name in pkg.dependencies ? 'dependencies' : 'devDependencies';
    const dir = 'node_modules/' + name;
    const spec = pkg[section][name];
    const metadata = await read(dir + '/package.json');
    for (const tree of [lock, installed]) {
      expect(Object.keys(tree).filter(key => key === dir || key.endsWith('/' + dir))).toEqual([dir]);
    }
    expect((await lstat(new URL(dir, root))).isSymbolicLink()).toBe(false);
    expect(metadata.name).toBe(name);
    if (!spec.startsWith('file:')) {
      expect(section).toBe('dependencies');
      expect(['reactive-md', 'reactive-md-editor']).toContain(name);
      expect(spec).toBe(metadata.version);
      const resolved = `https://registry.npmjs.org/${name}/-/${name}-${spec}.tgz`;
      const integrity = lock[dir].integrity;
      expect(integrity).toMatch(/^sha512-[A-Za-z0-9+/]{86}==$/);
      for (const inventory of inventories) {
        expect(inventory).toContain(`${name}@${spec} npm SRI: \`${integrity}\``);
      }
      expect(lock[''][section][name]).toBe(spec);
      for (const tree of [lock, installed]) {
        expect(tree[dir]).toMatchObject({
          version: spec, resolved, integrity, peerDependencies: metadata.peerDependencies,
        });
      }
      continue;
    }
    expect(spec).toMatch(/^file:vendor\/[\w.-]+\.tgz$/);
    const bytes = await readFile(new URL(spec.slice(5), root));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const prefix = sha256.slice(0, 12);
    for (const inventory of inventories) {
      expect(inventory).toContain('`' + spec.slice('file:vendor/'.length) + '`');
      expect(inventory).toContain(name + '@' + metadata.version + ': `' + sha256 + '`');
    }
    expect(spec).toBe('file:vendor/' + name + '-' + metadata.version + '-' + prefix + '.tgz');
    expect(lock[''][section][name]).toBe(spec);
    for (const tree of [lock, installed]) {
      expect(tree[dir]).toMatchObject({
        version: metadata.version, resolved: spec,
        integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
        peerDependencies: metadata.peerDependencies,
      });
    }
    if (section === 'devDependencies') {
      expect(metadata.private).toBe(true);
      expect(metadata.peerDependencies['reactive-md']).toBe(engine.version);
      expect(lock[dir].peerDependencies['reactive-md']).toBe(engine.version);
    }
  }
});
