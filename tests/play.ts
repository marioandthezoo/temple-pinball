import { Sound } from '../src/audio';
import { Game } from '../src/game';
import type { Layout } from '../src/layouts';

export const idle = { left: false, right: false, plunger: false, start: false, nudge: null };

/** A game with the first ball on the plunger. */
export function started(layouts?: Layout[]): Game {
  const g = new Game(new Sound(), layouts);
  g.startGame();
  return g;
}
