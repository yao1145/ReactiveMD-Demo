import type { LocalCompileOptions } from 'reactive-md';
import {
  LOCAL_DOCUMENT_EXPRESSIONS_PROTOCOL_V2,
  negotiateLocalDocumentExpressions,
  type LocalDocumentExpressionContractV2,
} from 'reactive-md/sdk';

export const DISCOUNT_FUNCTIONS_EXAMPLE = 'discount-functions';
let discount: LocalDocumentExpressionContractV2 | undefined;

/** Only this built-in example opts into the host-owned function. Never infer
 * capabilities from an untrusted source, title or saved document name. */
export function exampleDocumentFunctions(exampleId: string | undefined) {
  if (exampleId !== DISCOUNT_FUNCTIONS_EXAMPLE) return undefined;
  return discount ??= negotiateLocalDocumentExpressions({
    target: 'document',
    protocols: [LOCAL_DOCUMENT_EXPRESSIONS_PROTOCOL_V2],
    sdkRange: '^0.7.0',
    functions: [{
      name: 'discount', version: '1.0.0', result: 'number', dependencies: [],
      parameters: [{ name: 'price', kind: 'number' }, { name: 'rate', kind: 'number' }],
      body: 'price * (1 - rate / 100)',
    }],
  });
}

/** Build and preview must agree on the declaration slot for cache identity. */
export function exampleExpressionOptions(
  declaration?: LocalDocumentExpressionContractV2,
): Pick<LocalCompileOptions, 'documentExpressionsV2'> {
  return declaration ? { documentExpressionsV2: declaration } : {};
}
