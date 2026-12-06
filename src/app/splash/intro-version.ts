declare const __INTRO_VERSION__: string;

/** Version of the running site build; the intro replays when it changes. */
export const INTRO_VERSION: string = typeof __INTRO_VERSION__ === 'string' ? __INTRO_VERSION__ : 'dev';
