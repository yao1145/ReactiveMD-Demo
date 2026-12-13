import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const read = async (path: string) => JSON.parse(await readFile(new URL(path, root), 'utf8'));

it('uses one immutable engine for the editor, preview and all three installed fixtures', async () => {
  const pkg = await read('package.json');
  const lock = (await read('package-lock.json')).packages;
  const engine = await read('node_modules/reactive-md/package.json');
  const editor = await read('node_modules/reactive-md-editor/package.json');
  expect(editor.devDependencies['reactive-md']).toBe(pkg.dependencies['reactive-md']);
  expect(editor.peerDependencies['reactive-md']).toBe('^' + engine.version);

  for (const name of ['reactive-md', 'reactive-md-editor', 'reactive-md-game-2048-package',
    'reactive-md-tetris-package', 'reactive-md-sci-fi-theme']) {
    const section = name in pkg.dependencies ? 'dependencies' : 'devDependencies';
    const dir = 'node_modules/' + name;
    const spec = pkg[section][name];
    const metadata = await read(dir + '/package.json');
    expect(Object.keys(lock).filter(key => key === dir || key.endsWith('/' + dir))).toEqual([dir]);
    expect((await lstat(new URL(dir, root))).isSymbolicLink()).toBe(false);
    expect(metadata.name).toBe(name);
    expect(spec).toMatch(/^file:vendor\/[\w.-]+\.tgz$/);
    const bytes = await readFile(new URL(spec.slice(5), root));
    const prefix = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    expect(spec).toBe('file:vendor/' + name + '-' + metadata.version + '-' + prefix + '.tgz');
    expect(lock[''][section][name]).toBe(spec);
    expect(lock[dir]).toMatchObject({
      version: metadata.version, resolved: spec,
      integrity: 'sha512-' + createHash('sha512').update(bytes).digest('base64'),
    });
    if (section === 'devDependencies') {
      expect(metadata.private).toBe(true);
      expect(metadata.peerDependencies['reactive-md']).toBe(engine.version);
      expect(lock[dir].peerDependencies['reactive-md']).toBe(engine.version);
    }
  }
});
