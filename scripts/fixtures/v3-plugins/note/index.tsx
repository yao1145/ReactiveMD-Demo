import { defineLocalComponent } from 'reactive-md/sdk';
import { defineReactComponentPackage, type LocalComponentContext } from 'reactive-md/react';

const note = defineLocalComponent({
  id: 'demo-fixtures/note', name: 'note', version: '1.0.0',
  protocol: 'reactive-md-component/v1', form: 'container',
  props: { title: { kind: 'string', required: true } },
  structure: { rule: 'any', label: 'optional' },
  capabilities: { interactive: true, static: true, ssr: true, offline: true },
});
function Note({ props, children }: LocalComponentContext) {
  return <aside data-test-note><h2>{String(props.title)}</h2>{children.render()}</aside>;
}
export default defineReactComponentPackage({ ...note, render: Note, renderStatic: Note });
