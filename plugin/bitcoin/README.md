# bitcoin

**English** · [中文](README-ch.md)

`<bitcoin>` displays live BTC/USDT quotes through a host-authorized WebSocket channel. The component only knows the channel name; the endpoint, trading pair, validation and reconnect policy stay in host code.

This directory is the Demo copy. The **Bitcoin questionnaire** example in [`src/content/examples.ts`](../../src/content/examples.ts) pairs this card with the network questionnaire, and [`src/network/bitcoin-network.ts`](../../src/network/bitcoin-network.ts) grants Binance's public spot mirror through the `binance` channel in development and production.

## Layout

| Path | Purpose |
| --- | --- |
| `index.ts` | Root discovery shim for `plugin/<name>/` |
| `component.css` | Root style shim for Demo discovery |
| `src/node-entry.ts` | Package entry: default package, manifest and quote types |
| `src/manifests.ts` | `<bitcoin>` manifest: tag, props, capabilities and editor metadata |
| `src/components.tsx` | React implementation, static frame and subscription lifecycle |
| `src/quote.ts` | Quote shape and runtime type guard |
| `src/component.css` | Scoped component styles |
| `host/binance.ts` | Host WebSocket adapter: connect, parse, validate and reconnect |

## Use

`reactiveMd()` in `vite.config.ts` discovers this directory: the root `index.ts` and `component.css` are the entries, and the manifest reaches the compiler, the editor insertion menu and the offline bundle without a registration module. A document writes:

```md
<bitcoin label="BTC/USDT">
```

The host grants the channel:

```ts
import type { NetworkConfig } from 'reactive-md/runtime';
import { binanceTickerChannel } from './plugin/bitcoin/host/binance';

const network: NetworkConfig = {
  channels: {
    binance: { subscribe: binanceTickerChannel() },
  },
};
```

`binanceTickerChannel()` accepts two optional arguments:

| Option | Default | Meaning |
| --- | --- | --- |
| `symbol` | `btcusdt` | Binance spot pair, in either case |
| `endpoint` | `wss://data-stream.binance.vision/ws` | Binance's public market mirror; `wss://stream.binance.com:9443/ws` or a local test server also work |

A host that assembles components without Vite discovery wires the same pieces explicitly: `createLocalConfig` from `reactive-md/sdk` with the `bitcoin` manifest, `createReactConfig` from `reactive-md/react` with the package's `components`, and the channel above as `network`.

## Channel contract

The channel name defaults to `binance` and supports subscribe only. The host adapter maps Binance `24hrTicker` messages to this shape; the runtime checks each message with `isBitcoinQuote` before dispatching it:

| Field | Source | Meaning |
| --- | --- | --- |
| `symbol` | `s` | Trading pair, for example `BTCUSDT` |
| `price` | `c` | Last traded price |
| `changePercent` | `P` | 24-hour change; falls back to `(c - o) / o` when missing |
| `high` | `h` | 24-hour high |
| `low` | `l` | 24-hour low |
| `quoteVolume` | `q` | 24-hour quote-currency turnover |
| `eventTime` | `E` | Event time, milliseconds |

The stream URL is `${endpoint}/${symbol}@ticker`. One WebSocket serves each document and channel: the first visible instance subscribes, and the last unsubscribe, hidden instance, disabled state or static mode releases it. Reconnects start at 1 second, double per failed attempt up to 30 seconds, and a connection that stays unopened for 15 seconds counts as failed.

## Demo behavior

- This copy declares `capabilities.offline: true`. The Demo's offline bundle packs every discovered component and fails when one lacks `offline`; exported pages carry no host network grant, so they show the static or unavailable frame with no price.
- Live data needs interactive mode. Static preview renders the placeholder card through `renderStatic`.
- The default endpoint is Binance's public market mirror `data-stream.binance.vision`, which serves market data only. `stream.binance.com` is unreachable on some networks, hence the `endpoint` option. A failed connection keeps the last quote at reduced opacity with status `Reconnecting…` and updates again on recovery.
- Only Binance public market data is used; no API key is needed.
- Number formatting follows the document `locale`: `zh-CN` for Chinese, `en-US` for English.
- Styles use the semantic tokens `--surface`, `--ink`, `--line`, `--success`, `--danger` and `--warning`, and expose `data-rmd-component="bitcoin"`, `data-rmd-part`, `data-status`, `data-trend` and `data-has-quote` for theme decoration.
