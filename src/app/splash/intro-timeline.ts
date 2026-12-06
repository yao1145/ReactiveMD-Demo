import type { IntroDrive } from './intro-document';

export type IntroPhase = 'boot' | 'frame' | 'type' | 'react' | 'reveal' | 'hold' | 'out' | 'fade' | 'done';

/** Milliseconds each phase holds before the next one starts. */
export const INTRO_DURATIONS: Readonly<Record<Exclude<IntroPhase, 'done'>, number>> = {
  boot: 920,
  frame: 560,
  type: 2400,
  react: 1500,
  reveal: 700,
  hold: 700,
  // The text layer takes 200ms to leave; the rest is the beat before the
  // backdrop starts to fade.
  out: 240,
  fade: 340,
};

/** The version the intro last played for, kept in local storage. */
export const INTRO_SEEN_KEY = 'reactive-md:intro-seen';

/** The boot splash already showed the wordmark for this long, so the intro's own boot beat is brief. */
export const INTRO_BOOT_SKIP_MS = 900;

/** Boot beat length once the boot splash has already held the wordmark. */
export const INTRO_BOOT_SHORT_MS = 480;

/** A returning visitor already knows the brand, so its beat stays brief. */
export const INTRO_SHORT_HOLD_MS = 420;

/** How long the react phase waits for the playground underneath before revealing it. */
export const INTRO_READY_GRACE_MS = 1600;

/** The focus ring leads the driven value by this share of the react phase. */
export const INTRO_RING_LEAD = 0.03;

/** The focus ring lingers this share of the react phase after the value settles. */
export const INTRO_RING_TAIL = 0.07;

/** Share of a block's time slice spent typing; the rest is the beat before the preview catches up. */
const TYPE_FILL = 0.78;

const ORDER: readonly IntroPhase[] = ['boot', 'frame', 'type', 'react', 'reveal', 'hold', 'out', 'fade', 'done'];

export function nextPhase(phase: IntroPhase): IntroPhase {
  const index = ORDER.indexOf(phase);
  return ORDER[Math.min(ORDER.length - 1, index + 1)];
}

export interface IntroRequest {
  search: string;
  reducedMotion: boolean;
  /** Version the intro last played for, or null on a first visit. */
  seen: string | null;
  /** Version of the running site. */
  version: string;
}

/** `full` on a first visit or a version update, `short` for a returning visitor, `off` on request. */
export type IntroMode = 'full' | 'short' | 'off';

export function introMode(request: IntroRequest): IntroMode {
  const asked = new URLSearchParams(request.search).get('intro');
  if (asked === '0') return 'off';
  if (asked === '1') return 'full';
  if (request.reducedMotion) return 'off';
  return request.seen === request.version ? 'short' : 'full';
}

/** Characters typed at `progress` (0..1) of the type phase. */
export function typedAt(progress: number, blockEnds: readonly number[], length: number): number {
  if (progress <= 0) return 0;
  if (progress >= 1) return length;
  const count = blockEnds.length;
  // Each block takes a share of the phase equal to its share of the source, so
  // the caret moves at one speed however long the block is.
  let index = 0;
  while (index < count - 1 && progress > blockEnds[index] / length) index += 1;
  const from = index === 0 ? 0 : blockEnds[index - 1];
  const sliceStart = from / length;
  const sliceEnd = blockEnds[index] / length;
  const local = (progress - sliceStart) / Math.max(0.0001, sliceEnd - sliceStart);
  return from + Math.round((blockEnds[index] - from) * Math.min(1, local / TYPE_FILL));
}

/** Blocks whose source is complete at `typed` characters. */
export function completedBlocks(typed: number, blockEnds: readonly number[]): number {
  let completed = 0;
  for (const end of blockEnds) if (typed >= end) completed += 1;
  return completed;
}

/** Value of one drive at `progress` (0..1) of the react phase. */
export function driveValueAt(drive: IntroDrive, progress: number): number | boolean {
  const span = Math.max(0.0001, drive.end - drive.start);
  const local = Math.min(1, Math.max(0, (progress - drive.start) / span));
  if (typeof drive.from === 'number' && typeof drive.to === 'number') {
    const eased = 1 - (1 - local) ** 3;
    return Math.round(drive.from + (drive.to - drive.from) * eased);
  }
  return local >= 1 ? drive.to : drive.from;
}

/** Value of every driven parameter at `progress` (0..1) of the react phase. */
export function driveValuesAt(
  drives: readonly IntroDrive[],
  progress: number,
): { parameter: string; value: number | boolean }[] {
  // A parameter may be driven more than once; its latest started window wins.
  const current = new Map<string, IntroDrive>();
  for (const drive of drives) {
    const known = current.get(drive.parameter);
    if (!known || progress >= drive.start) current.set(drive.parameter, drive);
  }
  return [...current].map(([parameter, drive]) => ({ parameter, value: driveValueAt(drive, progress) }));
}

/** Parameter whose control wears the focus ring at `progress` (0..1) of the react phase. */
export function ringParametersAt(drives: readonly IntroDrive[], progress: number): string[] {
  // Only the drive that started last keeps its ring, so the eye follows one
  // control at a time.
  let latest: IntroDrive | null = null;
  for (const drive of drives) {
    if (progress < drive.start - INTRO_RING_LEAD) continue;
    if (!latest || drive.start > latest.start) latest = drive;
  }
  return latest && progress <= latest.end + INTRO_RING_TAIL ? [latest.parameter] : [];
}
