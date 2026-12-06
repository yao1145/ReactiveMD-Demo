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

const BLOCKS = [
  '# Reactive MD',
  '<slider bind="readers" label="Readers" initial="1" min="1" max="9">\n'
    + '<progress label="Live preview" value="{{ readers * 11 }}" color="#1f5ae8">',
  '<toggle bind="zh" label="中文">',
  '**{{ readers }}** reader{{ readers == 1 ? \'\' : \'s\' }} · '
    + '{{ zh ? "这份文档在读者的设备上运行" : "this document runs on the reader\'s device" }}.',
];

const DRIVES: readonly IntroDrive[] = [
  { parameter: 'readers', from: 1, to: 9, start: 0.04, end: 0.62, block: 1 },
  { parameter: 'zh', from: false, to: true, start: 0.7, end: 0.76, block: 2 },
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
