import { describe, expect, it } from 'vitest';
import { compileLocal, createLocalRuntime, type LocalCompileOptions } from 'reactive-md';
import { INTRO_DOCUMENT } from '../src/app/splash/intro-document';
import {
  INTRO_DURATIONS,
  completedBlocks,
  driveValueAt,
  driveValuesAt,
  nextPhase,
  ringParametersAt,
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
const [load, zh, finish] = drives;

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
    expect(runtime.parameterNames()).toEqual(expect.arrayContaining(['load', 'zh']));
    expect(runtime.getParameter('load')).toEqual(load.from);
    expect(runtime.getParameter('zh')).toEqual(zh.from);
    runtime.dispose();
  });

  it('fills the loading bar to exactly 100% at the end of the drive', () => {
    const result = compileLocal(source, options);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const runtime = createLocalRuntime(result.document);
    for (const { parameter, value } of driveValuesAt(drives, 1)) runtime.setParameter(parameter, value);
    expect(runtime.getParameter('load')).toBe(10);
    runtime.dispose();
  });
});

describe('intro timeline', () => {
  it('walks the phases in order and stops at done', () => {
    const order: IntroPhase[] = ['boot', 'frame', 'type', 'react', 'reveal', 'hold', 'out', 'fade'];
    expect(order.map(nextPhase)).toEqual(['frame', 'type', 'react', 'reveal', 'hold', 'out', 'fade', 'done']);
    expect(nextPhase('done')).toBe('done');
    expect(Object.keys(INTRO_DURATIONS).sort()).toEqual([...order].sort());
  });

  it('plays on a first visit and after a version update, unless the URL or motion settings say otherwise', () => {
    const version = 'a1b2c3d';
    expect(shouldPlayIntro({ search: '', reducedMotion: false, seen: null, version })).toBe(true);
    expect(shouldPlayIntro({ search: '', reducedMotion: false, seen: 'old-version', version })).toBe(true);
    expect(shouldPlayIntro({ search: '', reducedMotion: false, seen: version, version })).toBe(false);
    expect(shouldPlayIntro({ search: '', reducedMotion: true, seen: null, version })).toBe(false);
    expect(shouldPlayIntro({ search: '?intro=0', reducedMotion: false, seen: null, version })).toBe(false);
    expect(shouldPlayIntro({ search: '?intro=1', reducedMotion: true, seen: version, version })).toBe(true);
  });

  it('types every block inside its own slice', () => {
    expect(typedAt(0, blockEnds, source.length)).toBe(0);
    expect(typedAt(1, blockEnds, source.length)).toBe(source.length);
    // A block gets the share of the phase that matches its share of the source.
    blockEnds.forEach(end => {
      expect(typedAt(end / source.length, blockEnds, source.length)).toBe(end);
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
    expect(driveValueAt(load, load.start)).toBe(load.from);
    expect(driveValueAt(load, load.end)).toBe(load.to);
    expect(driveValueAt(load, (load.start + load.end) / 2)).toBeGreaterThan(load.from as number);
    expect(driveValueAt(zh, zh.start)).toBe(false);
    expect(driveValueAt(zh, zh.end)).toBe(true);
  });

  it('writes one value per parameter, letting the latest started window win', () => {
    const at = (progress: number) => Object.fromEntries(
      driveValuesAt(drives, progress).map(({ parameter, value }) => [parameter, value]),
    );
    expect(at(0)).toEqual({ load: 0, zh: false });
    expect(at(load.end)).toEqual({ load: 9, zh: false });
    expect(at(zh.end)).toEqual({ load: 9, zh: true });
    expect(at(finish.end)).toEqual({ load: 10, zh: true });
    expect(at(1)).toEqual({ load: 10, zh: true });
  });

  it('rings the control being driven and nothing else', () => {
    expect(ringParametersAt(drives, 0)).toEqual([]);
    expect(ringParametersAt(drives, (load.start + load.end) / 2)).toEqual(['load']);
    expect(ringParametersAt(drives, zh.start + 0.01)).toEqual(['zh']);
    expect(ringParametersAt(drives, (finish.start + finish.end) / 2)).toEqual(['load']);
    expect(ringParametersAt(drives, 1)).toEqual([]);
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
