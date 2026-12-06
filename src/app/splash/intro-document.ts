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

// A loading card: the slider fills the bar, the bar's label names the stage,
// and the toggle switches the stage text and the caption to Chinese.
const BLOCKS = [
  '# Reactive MD',
  '<slider bind="load" label="Loading" initial="0" min="0" max="10">\n'
    + '<toggle bind="zh" label="中文">',
  '<computed name="stage" value="{{ load < 3 ? 0 : load < 7 ? 1 : load < 9 ? 2 : load < 10 ? 3 : 4 }}">\n'
    + '<computed name="status" value="{{ (zh ? [\'正在初始化…\', \'正在加载资源…\', \'正在渲染文档…\', \'即将完成…\', \'准备就绪\']'
    + ' : [\'Initializing…\', \'Loading resources…\', \'Rendering document…\', \'Almost done…\', \'Ready\'])[stage] }}">\n'
    + '<progress label="{{ status }}" value="{{ load * 10 }}" color="#1f5ae8">',
  '{{ zh ? "这份文档在读者的设备上运行" : "This document runs on the reader’s device" }}.',
];

// The bar reaches 90% with the slider, the toggle switches language there, and
// the last step fills the bar to exactly 100% and holds it for the handover.
const DRIVES: readonly IntroDrive[] = [
  { parameter: 'load', from: 0, to: 9, start: 0.04, end: 0.52, block: 1 },
  { parameter: 'zh', from: false, to: true, start: 0.56, end: 0.62, block: 1 },
  { parameter: 'load', from: 9, to: 10, start: 0.68, end: 0.78, block: 1 },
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
