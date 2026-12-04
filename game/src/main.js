// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and win.
//
// ?seed=N fixes the system. ?shot=cover|station|survey|end|title (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, SHIP, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_ANOMALY, EVENT_DOCK, EVENT_HIT, EVENT_OVER,
  EVENT_SURVEY, EVENT_TRADE, EVENT_WIN,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_DOCK, ACTION_MUTE, ACTION_PAUSE,
  ACTION_TRADE_1, ACTION_TRADE_2, ACTION_TRADE_3, ACTION_TRADE_4, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
// Exposed for play-testing and screenshots; the game never reads it.
window.__world = world;
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0, performance.now() / 1000, world.score());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  /** Click-to-fly target: {kind:'point',x,y} | {kind:'planet',ref} | {kind:'station',ref} | null */
  let flyTo = null;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset(seed);
    flyTo = null;
    input.takeClick(); // the launch click is not a fly-to order
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    announce('Playing. Survey all 8 worlds, then dock at Port Meridian.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const score = world.score();
    if (score > best) {
      best = score;
      saveBest(best);
    }
    if (won) sound.win();
    else sound.over();
    announce(won
      ? `Grand Survey complete! Score ${score}.`
      : `Mission lost. Score ${score}. Best ${best}.`);
  }

  /** The command for this step: manual thrust, or the click-to-fly autopilot. */
  function readCommand() {
    const state = world.state;
    const cmd = { ax: 0, ay: 0, dock: false, trade: null };
    const manual = input.thrust();
    if (manual.x !== 0 || manual.y !== 0) {
      flyTo = null; // hands on the stick cancels the autopilot
      cmd.ax = manual.x;
      cmd.ay = manual.y;
      return cmd;
    }
    if (flyTo && !state.docked) {
      if (flyTo.kind === 'point') {
        const d = Math.hypot(flyTo.x - state.ship.x, flyTo.y - state.ship.y);
        if (d < 30) flyTo = null;
        else {
          const steer = world.steer(flyTo.x, flyTo.y, false);
          cmd.ax = steer.ax;
          cmd.ay = steer.ay;
        }
      } else if (flyTo.kind === 'planet') {
        const p = flyTo.ref;
        const range = p.def.radius + SHIP.scanRangeExtra;
        const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
        if (p.surveyed) flyTo = null;
        else {
          const hold = d < range * 0.85;
          const steer = world.steer(p.x, p.y, hold, hold ? p.vx : 0, hold ? p.vy : 0);
          cmd.ax = steer.ax;
          cmd.ay = steer.ay;
        }
      } else if (flyTo.kind === 'station') {
        const st = flyTo.ref;
        const d = Math.hypot(st.x - state.ship.x, st.y - state.ship.y);
        if (d < SHIP.dockRange) cmd.dock = true;
        else {
          const steer = world.steer(st.x, st.y, false);
          cmd.ax = steer.ax;
          cmd.ay = steer.ay;
        }
      }
    }
    return cmd;
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click || screen !== SCREEN_PLAY) return;
    const state = world.state;
    // A click on a trade button trades; anywhere else sets a fly-to order.
    if (state.docked) {
      const v = renderer.toView(click.x, click.y);
      for (const b of renderer.tradeButtons()) {
        if (b.enabled && v.x >= b.x && v.x <= b.x + b.w && v.y >= b.y && v.y <= b.y + b.h) {
          if (b.action === 'undock') {
            world.trade('undock');
            state.docked = null;
            announce('Undocked. Fly on.');
          } else if (world.trade(b.action)) sound.trade();
          return;
        }
      }
      return;
    }
    const cam = renderer.cameraFor(state, SCREEN_PLAY, performance.now() / 1000);
    const v = renderer.toView(click.x, click.y);
    const w = renderer.toWorld(v.x, v.y, cam);
    // Nearest planet or station to the click wins the order.
    let bestTarget = null;
    let bestD = Infinity;
    for (const p of state.planets) {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      if (d < p.def.radius + 150 && d < bestD) { bestD = d; bestTarget = { kind: 'planet', ref: p }; }
    }
    for (const st of state.stations) {
      const d = Math.hypot(w.x - st.x, w.y - st.y);
      if (d < st.def.radius + 90 && d < bestD) { bestD = d; bestTarget = { kind: 'station', ref: st }; }
    }
    flyTo = bestTarget ?? { kind: 'point', x: w.x, y: w.y };
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_DOCK) {
      const state = world.state;
      if (state.docked) {
        world.trade('undock');
        state.docked = null;
        announce('Undocked. Fly on.');
      } else {
        // Docking itself happens in the world step when in range.
        pendingDock = true;
      }
    }
    if (world.state.docked) {
      if (actions & ACTION_TRADE_1) { if (world.trade('sell-all')) sound.trade(); }
      else if (actions & ACTION_TRADE_2) { if (world.trade('buy-fuel')) sound.trade(); }
      else if (actions & ACTION_TRADE_3) { if (world.trade('repair')) sound.trade(); }
      else if (actions & ACTION_TRADE_4) {
        world.trade('undock');
        world.state.docked = null;
        announce('Undocked. Fly on.');
      }
    }
    handleClick();
  }

  let pendingDock = false;

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title's backdrop drifts on its own; nothing plays.
      world.state.time += STEP;
      return;
    }
    const cmd = readCommand();
    if (pendingDock) {
      cmd.dock = true;
      pendingDock = false;
    }
    const events = world.step(STEP, cmd);
    if (events & EVENT_SURVEY) {
      sound.survey();
      announce(`Charted a world — ${world.state.surveyed} of 8.`);
    }
    if (events & EVENT_ANOMALY) sound.anomaly();
    if (events & EVENT_DOCK) {
      sound.dock();
      announce(`Docked at ${world.state.docked.def.name}.`);
    }
    if (events & EVENT_TRADE) sound.trade();
    if (events & EVENT_HIT) announce(`Hull hit — ${Math.ceil(world.state.ship.hull)} left.`);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now / 1000, world.score());
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Voyage. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
