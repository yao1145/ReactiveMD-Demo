import type { NetworkConfig } from 'reactive-md/runtime';
import { binanceTickerChannel } from '../../plugin/bitcoin/host/binance';

let network: NetworkConfig | undefined;

/** The Demo host grants the public Binance spot mirror to the Bitcoin
 * questionnaire example in every build; the document only names the `binance`
 * channel. */
export function getBitcoinNetwork(): NetworkConfig {
  return network ??= {
    channels: {
      binance: { subscribe: binanceTickerChannel() },
    },
  };
}
