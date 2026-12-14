export function notebook(count) {
  return Array.from({ length: count }, (_, i) => [
    '## Experiment ' + i,
    'A **local** document combines observations, authored Markdown, and reusable interactive controls for analysis. '.repeat(4),
    '<panel title="Run ' + i + '">',
    '<slider bind="gain' + i + '" label="Gain" initial="2" min="0" max="100">',
    '<input bind="label' + i + '" label="Observation" initial="Signal">',
    '<toggle bind="show' + i + '" label="Show signal" initial="true">',
    '<select bind="mode' + i + '" label="Mode" initial="a">' + '\n<option value="a">Alpha</option>\n<option value="b">Beta</option>\n</select>',
    '<badge tone="success">Run complete</badge>',
    '<alert title="Note">\nCompare the observed and computed values.\n</alert>',
    '</panel>',
    '<table label="Results">\n| Item | Value |\n| --- | --- |\n| Signal | {{ gain' + i + ' * 5 }} |\n</table>',
    '<validation when="{{ gain' + i + ' < 0 }}" fields="gain' + i + '" message="Gain cannot be negative">',
    '<tabs label="Results">\n<tab label="Measured">Signal measures {{ gain' + i + ' }}.</tab>\n<tab label="Model">Prediction.</tab>\n</tabs>',
    '<chart title="Results">\n| Category | Value |\n| --- | ---: |\n| A | 1 |\n| B | 2 |\n</chart>',
    '<plot min="0" max="10" label="Line">\n$$ y = x $$\n</plot>',
    '<diagram label="Flow">\n<node id="a' + i + '" label="Alpha">A</node>\n<node id="b' + i + '" label="Beta">B</node>\n<edge from="a' + i + '" to="b' + i + '">\n</diagram>',
    '<data-table label="Samples" rows="{{ [1, 2, 3] }}" key="{{ item }}" max-rows="3">\n<column label="Value" value="{{ item }}">\n</data-table>',
    'A [cross reference][source] remains valid when defined after the whole document.',
  ].join('\n\n')).join('\n\n') + '\n\n[source]: https://example.com "Source"';
}
export const title = '# Orbital outpost planner';
export const marker = 'Visible sample q';
export const semantic = 'Response {{ gain0 * 5 }}.';
export const structure = 'First paragraph.\n\nSecond paragraph.';
export const table = '| Record | Result |\n| --- | --- |\n' + Array.from({ length: 800 },
  (_, i) => '| Observation ' + i + ' | Result ' + i + ' |').join('\n');
export function fixture(original, kind) {
  const insert = kind === 'semantic' ? semantic : kind === 'structure' ? structure :
    kind === 'table' ? table : marker;
  return original.replace(title, title + '\n\n' + insert) +
    (kind === 'ordinary' || kind === 'table' ? '' : '\n\n' + notebook(28));
}
