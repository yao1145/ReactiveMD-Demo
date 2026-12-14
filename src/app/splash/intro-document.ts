/**
 * The document the intro types and renders. Each block is one beat of the
 * reveal, and each drive is one control the intro moves once the document is
 * complete, so the preview reacts while the source stays still.
 */

export interface IntroDrive {
  /** Public parameter the intro writes. */
  parameter: string;
  from: number | boolean;
  to: number | boolean;
  /** Window inside the react phase, as a share of its duration. */
  start: number;
  end: number;
  /** Index of the block that declares the control. */
  block: number;
}

export interface IntroDocument {
  source: string;
  /** Offset just past each block in `source`. */
  blockEnds: readonly number[];
  /** First and last line of each block. */
  blockLines: readonly { from: number; to: number }[];
  drives: readonly IntroDrive[];
}

// Each control has its own block so the source follows the active control.
const BLOCKS = [
  '# Reactive MD',
  '<slider bind="pages" label="Pages" initial="0" max="10">',
  '<toggle bind="zh" label="中文">',
  '<progress label="Progress" value="{{ pages * 10 }}">\n'
    + '{{ zh ? "已读" : "Pages read" }} {{ pages }} / 10',
];

const DRIVES: readonly IntroDrive[] = [
  { parameter: 'pages', from: 0, to: 10, start: 0.04, end: 0.53, block: 1 },
  { parameter: 'zh', from: false, to: true, start: 0.66, end: 0.82, block: 2 },
];

function build(): IntroDocument {
  const source = BLOCKS.join('\n\n');
  const blockEnds: number[] = [];
  const blockLines: { from: number; to: number }[] = [];
  let offset = 0;
  let line = 0;
  BLOCKS.forEach((block, index) => {
    if (index > 0) {
      offset += 2;
      line += 2;
    }
    const from = line;
    const height = block.split('\n').length;
    offset += block.length;
    line += height - 1;
    blockEnds.push(offset);
    blockLines.push({ from, to: line });
  });
  return { source, blockEnds, blockLines, drives: DRIVES };
}

export const INTRO_DOCUMENT: IntroDocument = build();
