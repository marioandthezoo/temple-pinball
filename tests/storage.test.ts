import { afterEach, expect, test, vi } from 'vitest';
import { Sound } from '../src/audio';
import { Game } from '../src/game';
import { parseSettings } from '../src/settings';

const DEFAULTS = { music: true, sfx: true, voice: true };

test('settings ignore anything that is not a known on/off value', () => {
  expect(parseSettings(null)).toEqual(DEFAULTS);
  expect(parseSettings('not json')).toEqual(DEFAULTS);
  expect(parseSettings('null')).toEqual(DEFAULTS);
  expect(parseSettings('"abc"')).toEqual(DEFAULTS);
  expect(parseSettings('{"music":"<img src=x>","sfx":0,"extra":true,"__proto__":{"voice":false}}')).toEqual(DEFAULTS);
  expect(parseSettings('{"music":false,"voice":false}')).toEqual({ music: false, sfx: true, voice: false });
});

afterEach(() => vi.unstubAllGlobals());

test('high scores keep only real scores, best first', () => {
  vi.stubGlobal('localStorage', { getItem: () => '[5,"<img src=x>",1e999,-3,1.5,null,900,40]', setItem: () => {} });
  expect(new Game(new Sound()).highScores).toEqual([900, 40, 5]);
});
