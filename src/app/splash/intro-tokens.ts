/** Minimal syntax colouring for the typed source, in the editor's token palette. */

export type IntroTokenKind = 'text' | 'marker' | 'tag' | 'attr' | 'string' | 'expr' | 'strong';

export interface IntroToken {
  kind: IntroTokenKind;
  text: string;
  /** Inside a `**bold**` span. */
  strong?: boolean;
}

const PATTERN = /\{\{[^}]*\}\}|<\/?[a-zA-Z][\w-]*|(?<=\s)[\w-]+=|"[^"]*"|\*\*|^#{1,6}\s/g;

function kindOf(text: string): IntroTokenKind {
  if (text.startsWith('{{')) return 'expr';
  if (text.startsWith('<')) return 'tag';
  if (text.startsWith('"')) return 'string';
  if (text.startsWith('**')) return 'strong';
  if (text.startsWith('#')) return 'marker';
  return 'attr';
}

/**
 * Split one source line into coloured tokens. Unfinished syntax stays plain,
 * and `**` markers keep the tokens between them bold without hiding them.
 */
export function tokenizeIntroLine(line: string): IntroToken[] {
  const tokens: IntroToken[] = [];
  let index = 0;
  let strong = false;
  PATTERN.lastIndex = 0;
  let match = PATTERN.exec(line);
  while (match) {
    if (match.index > index) tokens.push({ kind: 'text', text: line.slice(index, match.index), strong });
    const text = match[0];
    if (text === '**') {
      tokens.push({ kind: 'strong', text });
      strong = !strong;
    } else {
      tokens.push({ kind: kindOf(text), text, strong });
    }
    index = match.index + text.length;
    match = PATTERN.exec(line);
  }
  if (index < line.length) tokens.push({ kind: 'text', text: line.slice(index), strong });
  return tokens;
}
