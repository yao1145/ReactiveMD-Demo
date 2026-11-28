import type { NetworkConfig } from 'reactive-md/runtime';
import { getBitcoinNetwork } from './bitcoin-network';
import { getSurveyNetwork } from './survey-network';

let network: NetworkConfig | undefined;

/** The Bitcoin questionnaire needs the Binance quote in every build and the
 * local survey channels when the Demo server provides them. */
export function getQuestionnaireNetwork(): NetworkConfig | undefined {
  const bitcoin = getBitcoinNetwork();
  const survey = getSurveyNetwork();
  if (survey === undefined) return bitcoin;
  return network ??= {
    channels: { ...survey.channels, ...bitcoin.channels },
  };
}
