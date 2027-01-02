/**
 * Ingången för tvOS: Swift anropar de här funktionerna i JavaScriptCore och får
 * tillbaka läget som JSON.
 */
import { botInput, createBot, type Bot, type Difficulty } from './ai';
import { alive, buildTarget, createGame, score, step } from './game';
import { CFG } from './config';
import { NO_INPUT, type GameEvent, type GameState, type Input } from './types';

let state: GameState = createGame();
let bots: Bot[] = [];
let humans = 0;
let events: GameEvent[] = [];

/** humans: antal spelare med handkontroll. Datorn tar resten. */
function newGame(seed: number, players: number, difficulty: Difficulty = 'normal') {
  state = createGame(seed);
  humans = players;
  bots = [0, 1].slice(humans).map((p) => createBot(p, difficulty, seed + p));
  events = [];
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
  // Flera steg kan köras per bildruta, så händelserna samlas till nästa avläsning.
  events.push(...state.events);
}

function snapshot(): string {
  const ghosts = state.vehicles.slice(0, humans)
    .filter((v) => alive(v) && v.blocks >= CFG.wallCost)
    .map((v) => buildTarget(state, v))
    .filter((slot) => slot !== null);
  const json = JSON.stringify({ ...state, events, ghosts, score: [score(state, 0), score(state, 1)] });
  events = [];
  return json;
}

(globalThis as unknown as { Siege: object }).Siege = { newGame, tick, snapshot };
