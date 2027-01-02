/**
 * Ingången för tvOS: Swift anropar de här funktionerna i JavaScriptCore och får
 * tillbaka läget som JSON.
 */
import { botInput, createBot, type Bot } from './ai';
import { createGame, score, step } from './game';
import { NO_INPUT, type GameState, type Input } from './types';

let state: GameState = createGame();
let bots: Bot[] = [];

/** humans: antal spelare med handkontroll. Datorn tar resten. */
function newGame(seed: number, humans: number) {
  state = createGame(seed);
  bots = [0, 1].slice(humans).map((p) => createBot(p, 'normal', seed + p));
}

/** controls: [x, y, skjut, bygg] för varje mänsklig spelare i tur och ordning. */
function tick(controls: number[], dt: number) {
  const inputs: Input[] = [NO_INPUT, NO_INPUT];
  for (let p = 0; p * 4 < controls.length; p++) {
    const [moveX, moveY, fire, build] = controls.slice(p * 4, p * 4 + 4);
    inputs[p] = { moveX, moveY, fire: !!fire, build: !!build };
  }
  for (const bot of bots) inputs[bot.player] = botInput(state, bot, dt);
  step(state, inputs, dt);
}

function snapshot(): string {
  return JSON.stringify({ ...state, score: [score(state, 0), score(state, 1)] });
}

(globalThis as unknown as { Siege: object }).Siege = { newGame, tick, snapshot };
