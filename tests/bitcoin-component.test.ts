import { describe, expect, it } from 'vitest';
import { compileLocal, createLocalRuntime } from 'reactive-md';
import { renderLocalStaticDocument } from 'reactive-md/react/server';
import type { LocalStandaloneBuild } from 'reactive-md/build';
import { createServer } from 'vite';
import { reactiveMd } from 'reactive-md/vite';
import { fileURLToPath } from 'node:url';
import bitcoinPackage from '../plugin/bitcoin';
import { parseBinanceTicker } from '../plugin/bitcoin/host/binance';
import { EXAMPLES, exampleSource } from '../src/content/examples';
import { getQuestionnaireNetwork } from '../src/network/questionnaire-network';
import { host } from '../extensions';

const RAW_TICKER = {
  e: '24hrTicker',
  E: 1_735_689_600_000,
  s: 'BTCUSDT',
  c: '97000.12',
  P: '2.34',
  h: '98250.50',
  l: '94100.25',
  q: '1195000000',
  o: '95000.00',
} as const;

describe('bitcoin component package', () => {
  it('registers the bitcoin tag with preview, static and offline rendering', () => {
    expect(bitcoinPackage.definition.name).toBe('bitcoin');
    expect(bitcoinPackage.definition.form).toBe('leaf');
    expect(bitcoinPackage.definition.props.channel).toMatchObject({ default: 'binance' });
    expect(bitcoinPackage.definition.capabilities).toMatchObject({
      interactive: true,
      static: true,
      ssr: true,
      offline: true,
    });
    expect(bitcoinPackage.components).toHaveLength(1);
    expect(bitcoinPackage.components[0].definition.name).toBe('bitcoin');
    expect(bitcoinPackage.components[0].render).toBeTypeOf('function');
    expect(bitcoinPackage.components[0].renderStatic).toBeTypeOf('function');
  });

  it('maps a valid Binance ticker and rejects malformed or foreign payloads', () => {
    expect(parseBinanceTicker(RAW_TICKER, 'BTCUSDT')).toEqual({
      symbol: 'BTCUSDT',
      price: 97_000.12,
      changePercent: 2.34,
      high: 98_250.5,
      low: 94_100.25,
      quoteVolume: 1_195_000_000,
      eventTime: 1_735_689_600_000,
    });
    expect(parseBinanceTicker(RAW_TICKER, 'btcusdt')).not.toBeNull();

    const rejected = [
      null,
      undefined,
      [],
      'BTCUSDT',
      { ...RAW_TICKER, e: 'trade' },
      { ...RAW_TICKER, s: 'ETHUSDT' },
      { ...RAW_TICKER, c: 'not-a-number' },
      { ...RAW_TICKER, h: null },
      { ...RAW_TICKER, q: '-1' },
    ];
    for (const raw of rejected) expect(parseBinanceTicker(raw, 'BTCUSDT')).toBeNull();
  });
});

describe('Demo bitcoin host registration', () => {
  it('keeps the bitcoin card inside the merged questionnaire example', async () => {
    const questionnaire = EXAMPLES.find(example => example.id === 'network-questionnaire');
    if (!questionnaire) throw new Error('Missing the Bitcoin questionnaire example.');
    expect(await exampleSource(questionnaire, 'en')).toContain('<bitcoin label="BTC/USDT">');
    expect(await exampleSource(questionnaire, 'zh')).toContain('<bitcoin label="BTC/USDT">');
    expect(EXAMPLES.some(example => example.id === 'bitcoin')).toBe(false);
  });

  it('grants binance and survey channels to the merged example', () => {
    const channels = getQuestionnaireNetwork()?.channels;
    expect(channels?.binance).toBeDefined();
    expect(channels?.answers).toBeDefined();
    expect(channels?.results).toBeDefined();
    expect(getQuestionnaireNetwork()).toBe(getQuestionnaireNetwork());
  });

  it('collects the directory component and style, then renders the static frame', () => {
    expect(host.config.registry.map(item => item.name)).toContain('bitcoin');
    expect(host.resources.map(item => item.id)).toContain('directory-plugin/bitcoin.css');
    const stylesheet = host.resources.find(item => item.id === 'directory-plugin/bitcoin.css');
    expect(stylesheet?.css).toContain('.rmd-bitcoin');

    const compiled = compileLocal('<bitcoin label="BTC/USDT">', { config: host.config });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    const runtime = createLocalRuntime(compiled.document);
    try {
      const rendered = renderLocalStaticDocument({
        document: compiled.document,
        runtime,
        reactConfig: host.reactConfig,
        resources: host.resources,
      });
      if (!rendered.ok) throw new Error(JSON.stringify(rendered.diagnostics));
      expect(rendered.markup).toContain('data-rmd-component="bitcoin"');
      expect(rendered.markup).toContain('rmd-bitcoin-static');
      expect(rendered.markup).toContain('data-status="static"');
      expect(rendered.markup).toContain('BTC/USDT');
    } finally {
      runtime.dispose();
    }
  });

  it('builds the Demo offline bundle with bitcoin registered', async () => {
    const root = fileURLToPath(new URL('../', import.meta.url));
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [reactiveMd()],
      server: { middlewareMode: true },
      optimizeDeps: { noDiscovery: true },
    });
    try {
      const discovered = (await server.ssrLoadModule('virtual:reactive-md/host')) as {
        host: { config: { registry: readonly { name: string }[] } };
      };
      expect(discovered.host.config.registry.map(item => item.name)).toContain('bitcoin');

      const bundleModule = (await server.ssrLoadModule('virtual:reactive-md/bundle')) as {
        default: LocalStandaloneBuild | { readonly error: string; readonly diagnostics: readonly unknown[] };
      };
      const bundle = bundleModule.default;
      if ('error' in bundle) throw new Error(`The Demo offline bundle rejected the host: ${bundle.error}`);
      expect(bundle.manifest.components.map(component => component.name)).toContain('bitcoin');
    } finally {
      await server.close();
    }
  }, 120_000);
});
