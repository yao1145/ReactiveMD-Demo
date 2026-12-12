import { defineLocalComponent } from 'reactive-md/sdk';
import { defineReactComponentPackage, type LocalComponentContext } from 'reactive-md/react';

const rating = defineLocalComponent({
  id: 'demo-fixtures/rating', name: 'rating', version: '1.0.0',
  protocol: 'reactive-md-component/v1', form: 'leaf',
  props: { label: { kind: 'string', required: true }, max: { kind: 'number', default: 5 } },
  bindings: { value: {
    kind: 'number', family: 'number', bind: 'bind', initial: 'initial', initialRule: 'nearest-zero',
    constraints: { min: { literal: 0 }, max: { prop: 'max' }, step: { literal: 1 } },
  } },
  structure: { rule: 'none' },
  capabilities: { interactive: true, static: true, ssr: true, offline: true },
});
function Rating({ props, bindings }: LocalComponentContext) {
  const value = Number(bindings.value.get());
  return <button type="button" aria-label={String(props.label)}
    onClick={() => bindings.value.set(Math.min(Number(props.max), value + 1))}>{value}</button>;
}
export default defineReactComponentPackage({ ...rating, render: Rating, renderStatic: Rating });
