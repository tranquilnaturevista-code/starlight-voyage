// The screenshot scenes behind ?shot=cover|station|survey|end. Each one
// plays the real rules forward from a fresh world with the autopilot, so
// every frame is what a real game looks like and the same seed always gives
// the same frame. Cover: mid-flight, first scan under way. Station: docked
// at Port Meridian with the trade terminal open. Survey: deep in the run,
// several worlds charted. End: a careful full run to the Grand Survey.
import { SHIP, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const COVER_SECONDS = 40;
const SURVEY_SECONDS = 55;
const STATION_LIMIT_SECONDS = 120;
const END_LIMIT_SECONDS = 900;

function playForward(world, seconds) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events = world.step(STEP, world.autopilot('survey'));
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset(7);
  if (name === 'station') {
    // Fly home and dock; stop the moment the trade terminal opens.
    for (let i = 0; i < STATION_LIMIT_SECONDS / STEP; i += 1) {
      world.step(STEP, world.autopilot('station'));
      if (world.state.docked) break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'survey') {
    playForward(world, SURVEY_SECONDS);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'end') {
    const events = playForward(world, END_LIMIT_SECONDS);
    if (events & EVENT_WIN || world.state.won) return { screen: SCREEN_WIN };
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'title') {
    playForward(world, 5);
    return { screen: SCREEN_TITLE };
  }
  // cover
  playForward(world, COVER_SECONDS);
  return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
}
