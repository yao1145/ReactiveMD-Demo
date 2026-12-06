import { describe, expect, it } from 'vitest';
import { compileLocal, createLocalRuntime, type LocalCompileOptions } from 'reactive-md';
import { INTRO_DOCUMENT } from '../src/app/splash/intro-document';
import {
  INTRO_DURATIONS,
  completedBlocks,
  driveValueAt,
  nextPhase,
  shouldPlayIntro,
  typedAt,
  type IntroPhase,
} from '../src/app/splash/intro-timeline';
import { tokenizeIntroLine } from '../src/app/splash/intro-tokens';

// The browser check renders the document with the demo host; this keeps the
// unit check to the syntax and parameters the intro depends on.
const options: LocalCompileOptions = {
  enableCss: true,
  enableJavaScript: false,
  enableExtendedHtml: false,
  markdownBreaks: true,
  strict: true,
};

const { source, blockEnds, blockLines, drives } = INTRO_DOCUMENT;

describe('intro document', () => {
  it('ends every block on a block boundary', () => {
    expect(blockEnds).toHaveLength(4);
    expect(blockEnds.at(-1)).toBe(source.length);
    expect(source.slice(0, blockEnds[0])).toBe('# Reactive MD');
    expect(blockLines[0]).toEqual({ from: 0, to: 0 });
    // Blocks are separated by one blank line.
    expect(blockLines[1].from).toBe(2);
  });

  it('compiles without diagnostics and exposes the driven parameters', () => {
    const result = compileLocal(source, options);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.diagnostics).toEqual([]);
    const runtime = createLocalRuntime(result.document);
    expect(runtime.parameterNames()).toEqual(expect.arrayContaining(['readers', 'zh']));
    for (const drive of drives) expect(runtime.getParameter(drive.parameter)).toEqual(drive.from);
    runtime.dispose();
  });
});

describe('intro timeline', () => {
  it('walks the phases in order and stops at done', () => {
    const order: IntroPhase[] = ['boot', 'frame', 'type', 'react', 'reveal', 'out'];
    expect(order.map(nextPhase)).toEqual(['frame', 'type', 'react', 'reveal', 'out', 'done']);
    expect(nextPhase('done')).toBe('done');
    expect(Object.keys(INTRO_DURATIONS).sort()).toEqual([...order].sort());
  });

  it('plays once per session, unless the URL or motion settings say otherwise', () => {
    expect(shouldPlayIntro({ search: '', reducedMotion: false, seen: false })).toBe(true);
    expect(shouldPlayIntro({ search: '', reducedMotion: false, seen: true })).toBe(false);
    expect(shouldPlayIntro({ search: '', reducedMotion: true, seen: false })).toBe(false);
    expect(shouldPlayIntro({ search: '?intro=0', reducedMotion: false, seen: false })).toBe(false);
    expect(shouldPlayIntro({ search: '?intro=1', reducedMotion: true, seen: true })).toBe(true);
  });

  it('types every block inside its own slice', () => {
    const count = blockEnds.length;
    expect(typedAt(0, blockEnds, source.length)).toBe(0);
    expect(typedAt(1, blockEnds, source.length)).toBe(source.length);
    blockEnds.forEach((end, index) => {
      expect(typedAt((index + 1) / count, blockEnds, source.length)).toBe(end);
    });
    let previous = 0;
    for (let step = 0; step <= 200; step += 1) {
      const typed = typedAt(step / 200, blockEnds, source.length);
      expect(typed).toBeGreaterThanOrEqual(previous);
      previous = typed;
    }
  });

  it('counts a block as complete only at its end', () => {
    expect(completedBlocks(0, blockEnds)).toBe(0);
    blockEnds.forEach((end, index) => {
      expect(completedBlocks(end - 1, blockEnds)).toBe(index);
      expect(completedBlocks(end, blockEnds)).toBe(index + 1);
    });
  });

  it('eases numeric drives and flips boolean drives at the end of their window', () => {
    const [readers, zh] = drives;
    expect(driveValueAt(readers, readers.start)).toBe(readers.from);
    expect(driveValueAt(readers, readers.end)).toBe(readers.to);
    expect(driveValueAt(readers, (readers.start + readers.end) / 2)).toBeGreaterThan(readers.from as number);
    expect(driveValueAt(zh, zh.start)).toBe(false);
    expect(driveValueAt(zh, zh.end)).toBe(true);
  });
});

describe('intro source tokens', () => {
  it('colours tags, attributes and strings', () => {
    const tokens = tokenizeIntroLine('<slider bind="readers" label="Readers">');
    expect(tokens.map(token => token.kind)).toEqual(['tag', 'text', 'attr', 'string', 'text', 'attr', 'string', 'text']);
    expect(tokens[0].text).toBe('<slider');
    expect(tokens[2].text).toBe('bind=');
  });

  it('colours interpolations and headings', () => {
    const heading = tokenizeIntroLine('# Reactive MD')[0];
    expect([heading.kind, heading.text]).toEqual(['marker', '# ']);
    const tokens = tokenizeIntroLine('**{{ readers }}**');
    expect(tokens.map(token => [token.kind, token.text])).toEqual([
      ['strong', '**'],
      ['expr', '{{ readers }}'],
      ['strong', '**'],
    ]);
    // The interpolation between the markers stays bold.
    expect(tokens[1].strong).toBe(true);
  });

  it('keeps unfinished syntax plain', () => {
    expect(tokenizeIntroLine('<slider bind="read').map(token => token.kind))
      .toEqual(['tag', 'text', 'attr', 'text']);
    expect(tokenizeIntroLine('{{ rea').map(token => token.kind)).toEqual(['text']);
  });
});
