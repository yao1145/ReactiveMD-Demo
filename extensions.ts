/** Compatibility entry for host consumers and Demo example metadata. */
export { host } from 'virtual:reactive-md/host';
import type { PlaygroundExample } from './src/content/examples';

/** Host metadata stays beside the registration; the virtual module exposes it. */
export const examples: readonly PlaygroundExample[] = [{
  id: 'games', section: 'integration',
  title: 'Games', titleZh: '小游戏',
  async loadSource(language) {
    const { gamesSource } = await import('./src/content/games-source');
    return gamesSource(language === 'zh');
  },
}];
