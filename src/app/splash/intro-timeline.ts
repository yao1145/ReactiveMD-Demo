import type { IntroDrive } from './intro-document';

export type IntroPhase = 'boot' | 'frame' | 'type' | 'react' | 'reveal' | 'out' | 'done';

/** Milliseconds each phase holds before the next one starts. */
export const INTRO_DURATIONS: Readonly<Record<Exclude<IntroPhase, 'done'>, number>> = {
  boot: 620,
  frame: 560,
  type: 1900,
  react: 1500,
  reveal: 640,
  out: 380,
};

/** The intro plays once per browser session unless the URL asks for it again. */
export const INTRO_SEEN_KEY = 'reactive-md:intro-seen';

/** The boot splash already showed the wordmark for this long, so the intro's own boot beat is brief. */
export const INTRO_BOOT_SKIP_MS = 900;

/** Boot beat length once the boot splash has already held the wordmark. */
export const INTRO_BOOT_SHORT_MS = 180;

/** How long the react phase waits for the playground underneath before revealing it. */
export const INTRO_READY_GRACE_MS = 1600;

/** Share of a block's time slice spent typing; the rest is the beat before the preview catches up. */
const TYPE_FILL = 0.78;

const ORDER: readonly IntroPhase[] = ['boot', 'frame', 'type', 'react', 'reveal', 'out', 'done'];

export function nextPhase(phase: IntroPhase): IntroPhase {
  const index = ORDER.indexOf(phase);
  return ORDER[Math.min(ORDER.length - 1, index + 1)];
}

export interface IntroRequest {
  search: string;
  reducedMotion: boolean;
  seen: boolean;
}

export function shouldPlayIntro(request: IntroRequest): boolean {
  const asked = new URLSearchParams(request.search).get('intro');
  if (asked === '0') return false;
  if (asked === '1') return true;
  if (request.reducedMotion) return false;
  return !request.seen;
}

/** Characters typed at `progress` (0..1) of the type phase. */
export function typedAt(progress: number, blockEnds: readonly number[], length: number): number {
  if (progress <= 0) return 0;
  if (progress >= 1) return length;
  const count = blockEnds.length;
  const index = Math.min(count - 1, Math.floor(progress * count));
  const from = index === 0 ? 0 : blockEnds[index - 1];
  const local = progress * count - index;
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
