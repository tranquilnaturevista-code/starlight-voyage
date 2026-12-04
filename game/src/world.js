// The rules and state, with no drawing and no browser in it: a ship flying
// a procedurally built star system, scanning its eight worlds, trading at
// stations, dodging the asteroid belt. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. The autopilot steers the same way a
// player would (fly to a target, brake, hold still to scan), so the
// screenshot scenes and click-to-fly play by the real rules.
import {
  ANOMALIES, BELT, PLANETS, PRICES, SHIP, STATIONS, START, SUN, TRADE, WORLD,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_SURVEY = 1;
export const EVENT_ANOMALY = 2;
export const EVENT_HIT = 4;
export const EVENT_DOCK = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_TRADE = 64;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(random) {
  const state = {
    ship: null, planets: [], stations: [], asteroids: [], anomalies: [],
    stars: [], nebulae: [], particles: [],
    res: null, log: [], time: 0, surveyed: 0, docked: null,
    over: false, won: false, overReason: '', stranded: 0, scanTarget: null,
    autopilot: null, // {x, y, kind, ref} or null
  };

  function addLog(text) {
    state.log.push({ t: state.time, text });
    if (state.log.length > 40) state.log.shift();
  }

  let rnd = random;

  function reset(seed) {
    // A numbered seed restarts the random stream, so a staged scene is the
    // same every time it runs.
    if (Number.isInteger(seed)) rnd = createRandom(seed);
    state.ship = {
      x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: START.fuel, hull: START.hull, invuln: 0, thrusting: false,
    };
    state.planets = PLANETS.map((def, i) => ({
      def, angle: (i / PLANETS.length) * Math.PI * 2 + (rnd() - 0.5) * 0.5,
      speed: 14 / def.orbit, x: 0, y: 0, surveyed: false, scan: 0,
      craters: Array.from({ length: 5 }, () => ({ a: rnd() * Math.PI * 2, d: rnd() * 0.6, r: 0.1 + rnd() * 0.16 })),
    }));
    state.stations = STATIONS.map((def) => ({
      def, x: SUN.x + def.orbit * Math.cos(def.angle), y: SUN.y + def.orbit * Math.sin(def.angle), spin: 0,
    }));
    // Home station is the start: the ship wakes beside Port Meridian.
    state.ship.x = state.stations[0].x + 90;
    state.ship.y = state.stations[0].y + 40;
    state.asteroids = [];
    for (let i = 0; i < BELT.count; i += 1) {
      const orbit = BELT.inner + rnd() * (BELT.outer - BELT.inner);
      state.asteroids.push({
        angle: rnd() * Math.PI * 2, orbit, speed: 11 / orbit,
        size: 10 + rnd() * 16, rot: rnd() * Math.PI * 2, rotSpeed: (rnd() - 0.5) * 0.8,
        x: 0, y: 0,
        verts: Array.from({ length: 8 }, (_, k) => 0.7 + rnd() * 0.6 + 0.1 * Math.sin(k * 2.3)),
      });
    }
    state.anomalies = [];
    for (let i = 0; i < ANOMALIES; i += 1) {
      const a = rnd() * Math.PI * 2;
      const r = 700 + rnd() * 1100;
      state.anomalies.push({ x: SUN.x + r * Math.cos(a), y: SUN.y + r * Math.sin(a), taken: false, phase: rnd() * Math.PI * 2 });
    }
    state.stars = [];
    for (let i = 0; i < 420; i += 1) {
      state.stars.push({ x: rnd() * WORLD.width, y: rnd() * WORLD.height, r: 0.5 + rnd() * 1.4, tw: rnd() * Math.PI * 2, layer: rnd() });
    }
    state.nebulae = [];
    const nebColors = ['#1b2f5e', '#3d1b5e', '#0f3d3a', '#5e1b2f'];
    for (let i = 0; i < 9; i += 1) {
      state.nebulae.push({
        x: rnd() * WORLD.width, y: rnd() * WORLD.height, r: 420 + rnd() * 480,
        color: nebColors[i % nebColors.length],
      });
    }
    state.particles = [];
    state.res = { ore: 0, crystal: 0, bio: 0, data: 0, credits: START.credits };
    state.log = [];
    state.time = 0;
    state.surveyed = 0;
    state.docked = null;
    state.over = false;
    state.won = false;
    state.overReason = '';
    state.stranded = 0;
    state.scanTarget = null;
    state.autopilot = null;
    updatePositions(0);
    addLog('Launched from Port Meridian. Survey all 8 worlds, then come home.');
  }

  function updatePositions(dt) {
    for (const p of state.planets) {
      p.angle += p.speed * dt;
      p.x = SUN.x + p.def.orbit * Math.cos(p.angle);
      p.y = SUN.y + p.def.orbit * Math.sin(p.angle);
      // Tangential velocity: 14 px/s along the orbit, so a ship holding
      // station on a world can match it instead of chasing it forever.
      p.vx = -Math.sin(p.angle) * 14;
      p.vy = Math.cos(p.angle) * 14;
    }
    for (const a of state.asteroids) {
      a.angle += a.speed * dt;
      a.rot += a.rotSpeed * dt;
      a.x = SUN.x + a.orbit * Math.cos(a.angle);
      a.y = SUN.y + a.orbit * Math.sin(a.angle);
    }
    for (const s of state.stations) s.spin += dt * 0.5;
  }

  /** Steer toward a point and stop there: desired velocity scales with distance. `tvx/tvy` is the target's own velocity, matched when holding. */
  function arriveCommand(tx, ty, hold, tvx, tvy) {
    const s = state.ship;
    const dx = tx - s.x;
    const dy = ty - s.y;
    const d = Math.hypot(dx, dy);
    const want = hold ? 0 : clamp(d * 0.9, 0, SHIP.maxSpeed);
    const dvx = (tvx || 0) + (d > 0.01 ? (dx / d) * want : 0) - s.vx;
    const dvy = (tvy || 0) + (d > 0.01 ? (dy / d) * want : 0) - s.vy;
    const mag = Math.hypot(dvx, dvy);
    if (mag < 4) return { ax: 0, ay: 0 };
    const k = Math.min(1, mag / (SHIP.accel * (1 / 60)));
    return { ax: (dvx / mag) * k, ay: (dvy / mag) * k };
  }

  /**
   * The autopilot's command for one step. `goal` is 'survey' (nearest
   * unsurveyed world, then home), 'station' (nearest station) or null
   * (hold position). It refuels and repairs itself at stations, sells what
   * it carries when it needs credits, and steers around asteroids.
   */
  function autopilot(goal) {
    const s = state.ship;
    const cmd = { ax: 0, ay: 0, dock: false, trade: null };
    if (state.docked) {
      const st = state.docked;
      // Sell everything, then fuel up and repair, then leave.
      if (state.res.ore > 0 || state.res.crystal > 0 || state.res.bio > 0) {
        cmd.trade = 'sell-all';
        return cmd;
      }
      if (s.fuel < 98 && state.res.credits >= TRADE.fuelPrice) { cmd.trade = 'buy-fuel'; return cmd; }
      if (s.hull < 98 && state.res.credits >= TRADE.repairPrice) { cmd.trade = 'repair'; return cmd; }
      if (state.surveyed >= PLANETS.length && st.def.name === 'Port Meridian') return cmd; // win lands in step()
      cmd.trade = 'undock';
      return cmd;
    }
    const needStation = s.fuel < 32 || s.hull < 34;
    let target = null;
    let hold = false;
    let targetVx = 0;
    let targetVy = 0;
    if (needStation || goal === 'station') {
      let best = null;
      let bestD = Infinity;
      for (const st of state.stations) {
        const d = dist(s.x, s.y, st.x, st.y);
        if (d < bestD) { bestD = d; best = st; }
      }
      target = { x: best.x, y: best.y };
      if (bestD < SHIP.dockRange) { cmd.dock = true; return cmd; }
    } else if (goal === 'survey') {
      let planet = null;
      let bestD = Infinity;
      for (const p of state.planets) {
        if (p.surveyed) continue;
        const d = dist(s.x, s.y, p.x, p.y);
        if (d < bestD) { bestD = d; planet = p; }
      }
      if (!planet) {
        // All surveyed: fly home to Port Meridian.
        const home = state.stations[0];
        target = { x: home.x, y: home.y };
        if (dist(s.x, s.y, home.x, home.y) < SHIP.dockRange) { cmd.dock = true; return cmd; }
      } else {
        const range = planet.def.radius + SHIP.scanRangeExtra;
        const d = dist(s.x, s.y, planet.x, planet.y);
        if (d < range * 0.85) { hold = true; target = { x: planet.x, y: planet.y }; targetVx = planet.vx; targetVy = planet.vy; }
        else target = { x: planet.x, y: planet.y };
      }
    } else {
      return cmd; // hold still
    }
    const steer = arriveCommand(target.x, target.y, hold, targetVx, targetVy);
    cmd.ax = steer.ax;
    cmd.ay = steer.ay;
    // Steer around the nearest asteroid dead ahead.
    for (const a of state.asteroids) {
      const dx = a.x - s.x;
      const dy = a.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 130 && d > 1) {
        const push = (130 - d) / 130;
        cmd.ax -= (dx / d) * push * 1.4;
        cmd.ay -= (dy / d) * push * 1.4;
      }
    }
    const m = Math.hypot(cmd.ax, cmd.ay);
    if (m > 1) { cmd.ax /= m; cmd.ay /= m; }
    return cmd;
  }

  function trade(action) {
    const s = state.ship;
    const r = state.res;
    if (!state.docked) return false;
    if (action === 'sell-all') {
      const gain = r.ore * TRADE.orePrice + r.crystal * TRADE.crystalPrice + r.bio * TRADE.bioPrice;
      if (gain <= 0) return false;
      r.credits += gain;
      addLog(`Sold cargo at ${state.docked.def.name}: +${gain} credits.`);
      r.ore = 0; r.crystal = 0; r.bio = 0;
      return true;
    }
    if (action === 'buy-fuel') {
      if (r.credits < TRADE.fuelPrice || s.fuel >= 100) return false;
      const buy = Math.min(20, 100 - s.fuel);
      const cost = Math.ceil(buy / PRICES.fuelPerCredit);
      if (r.credits < cost) return false;
      r.credits -= cost;
      s.fuel += buy;
      return true;
    }
    if (action === 'repair') {
      if (r.credits < TRADE.repairPrice || s.hull >= 100) return false;
      const fix = Math.min(25, 100 - s.hull);
      const cost = Math.ceil(fix * TRADE.repairPrice);
      if (r.credits < cost) return false;
      r.credits -= cost;
      s.hull += fix;
      return true;
    }
    return false;
  }

  function damage(amount, events) {
    const s = state.ship;
    if (s.invuln > 0) return events;
    s.hull -= amount;
    s.invuln = 1.2;
    if (s.hull <= 0) {
      s.hull = 0;
      state.over = true;
      state.overReason = 'hull';
      return events | EVENT_HIT | EVENT_OVER;
    }
    return events | EVENT_HIT;
  }

  /**
   * One fixed step. `cmd` is {ax, ay} thrust (-1..1 each), dock (edge),
   * trade (action string or null). Returns event bit flags.
   */
  function step(dt, cmd) {
    let events = 0;
    if (state.over || state.won) return events;
    state.time += dt;
    updatePositions(dt);
    const s = state.ship;
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

    if (cmd.trade) {
      if (cmd.trade === 'undock') {
        state.docked = null;
        state.autopilot = null;
      } else if (trade(cmd.trade)) events |= EVENT_TRADE;
    }
    if (cmd.dock && !state.docked) {
      for (const st of state.stations) {
        if (dist(s.x, s.y, st.x, st.y) < SHIP.dockRange) {
          state.docked = st;
          s.vx = 0; s.vy = 0;
          addLog(`Docked at ${st.def.name}.`);
          events |= EVENT_DOCK;
          break;
        }
      }
    }

    if (state.docked) {
      const st = state.docked;
      s.x += (st.x + 70 - s.x) * Math.min(1, dt * 3);
      s.y += (st.y + 30 - s.y) * Math.min(1, dt * 3);
      s.thrusting = false;
      if (state.surveyed >= PLANETS.length && st.def.name === 'Port Meridian') {
        state.won = true;
        events |= EVENT_WIN;
      }
      return events;
    }

    // Thrust, drag, move.
    const ax = clamp(cmd.ax || 0, -1, 1);
    const ay = clamp(cmd.ay || 0, -1, 1);
    const thrusting = ax !== 0 || ay !== 0;
    s.thrusting = thrusting;
    if (thrusting) {
      if (s.fuel > 0) {
        s.vx += ax * SHIP.accel * dt;
        s.vy += ay * SHIP.accel * dt;
        s.fuel = Math.max(0, s.fuel - SHIP.thrustFuel * dt);
        s.angle = Math.atan2(ay, ax);
      }
    } else {
      s.fuel = Math.max(0, s.fuel - SHIP.idleFuel * dt);
    }
    const dragK = Math.exp(-SHIP.drag * dt);
    s.vx *= dragK;
    s.vy *= dragK;
    const speed = Math.hypot(s.vx, s.vy);
    if (speed > SHIP.maxSpeed) {
      s.vx = (s.vx / speed) * SHIP.maxSpeed;
      s.vy = (s.vy / speed) * SHIP.maxSpeed;
    }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    // The system edge pushes back; there is nothing beyond the chart.
    if (s.x < 60) { s.x = 60; s.vx = Math.abs(s.vx) * 0.5; }
    if (s.x > WORLD.width - 60) { s.x = WORLD.width - 60; s.vx = -Math.abs(s.vx) * 0.5; }
    if (s.y < 60) { s.y = 60; s.vy = Math.abs(s.vy) * 0.5; }
    if (s.y > WORLD.height - 60) { s.y = WORLD.height - 60; s.vy = -Math.abs(s.vy) * 0.5; }

    // Thruster particles.
    if (thrusting && s.fuel > 0 && state.particles.length < 140) {
      const bx = s.x - Math.cos(s.angle) * 16;
      const by = s.y - Math.sin(s.angle) * 16;
      state.particles.push({
        x: bx, y: by,
        vx: -Math.cos(s.angle) * 90 + (random() - 0.5) * 40,
        vy: -Math.sin(s.angle) * 90 + (random() - 0.5) * 40,
        life: 0.5,
      });
    }
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // The sun burns: heat damage inside its corona, then a shove out.
    const sunD = dist(s.x, s.y, SUN.x, SUN.y);
    if (sunD < SUN.radius + 80) {
      s.hull -= 12 * dt;
      const push = (SUN.radius + 80 - sunD) * 2.2;
      s.vx += ((s.x - SUN.x) / Math.max(1, sunD)) * push * dt * 10;
      s.vy += ((s.y - SUN.y) / Math.max(1, sunD)) * push * dt * 10;
      if (s.hull <= 0) {
        s.hull = 0;
        state.over = true;
        state.overReason = 'sun';
        return events | EVENT_OVER;
      }
    }

    // Planets are solid: bounce off, a scrape costs hull.
    for (const p of state.planets) {
      const d = dist(s.x, s.y, p.x, p.y);
      const min = p.def.radius + SHIP.radius;
      if (d < min && d > 0.01) {
        const nx = (s.x - p.x) / d;
        const ny = (s.y - p.y) / d;
        s.x = p.x + nx * min;
        s.y = p.y + ny * min;
        const into = s.vx * nx + s.vy * ny;
        if (into < 0) {
          s.vx -= 1.6 * into * nx;
          s.vy -= 1.6 * into * ny;
          events = damage(4, events);
        }
      }
    }

    // Asteroids: a hit costs hull and knocks the ship away.
    for (const a of state.asteroids) {
      const d = dist(s.x, s.y, a.x, a.y);
      const min = a.size + SHIP.radius;
      if (d < min && d > 0.01) {
        const nx = (s.x - a.x) / d;
        const ny = (s.y - a.y) / d;
        s.x = a.x + nx * min;
        s.y = a.y + ny * min;
        const into = s.vx * nx + s.vy * ny;
        if (into < 0) {
          s.vx -= 1.8 * into * nx;
          s.vy -= 1.8 * into * ny;
          events = damage(12, events);
        }
      }
    }

    // Scanning: hold inside a world's scan ring to chart it.
    let nearest = null;
    let nearestD = Infinity;
    for (const p of state.planets) {
      const d = dist(s.x, s.y, p.x, p.y);
      if (d < nearestD) { nearestD = d; nearest = p; }
    }
    state.scanTarget = null;
    if (nearest && !nearest.surveyed) {
      const range = nearest.def.radius + SHIP.scanRangeExtra;
      if (nearestD < range) {
        state.scanTarget = nearest;
        nearest.scan += dt;
        if (nearest.scan >= SHIP.scanSeconds) {
          nearest.surveyed = true;
          nearest.scan = 0;
          state.surveyed += 1;
          const def = nearest.def;
          state.res.data += def.data;
          state.res.ore += def.ore;
          state.res.crystal += def.crystal;
          state.res.bio += def.bio;
          state.res.credits += 15;
          const haul = [];
          if (def.ore) haul.push(`${def.ore} ore`);
          if (def.crystal) haul.push(`${def.crystal} crystal`);
          if (def.bio) haul.push(`${def.bio} bio`);
          addLog(`Charted ${def.name} (${def.kind}) — ${def.blurb} +${def.data} data${haul.length ? `, ${haul.join(', ')}` : ''}.`);
          events |= EVENT_SURVEY;
        }
      } else {
        nearest.scan = Math.max(0, nearest.scan - dt * 2);
      }
    }

    // Anomalies: derelict probes, worth data and credits.
    for (const a of state.anomalies) {
      if (a.taken) continue;
      if (dist(s.x, s.y, a.x, a.y) < 46) {
        a.taken = true;
        state.res.data += 25;
        state.res.credits += 20;
        addLog('Recovered a derelict probe — old star charts inside. +25 data, +20 credits.');
        events |= EVENT_ANOMALY;
      }
    }

    // Out of fuel: drift, then the run ends stranded.
    if (s.fuel <= 0) {
      state.stranded += dt;
      if (state.stranded > 15) {
        state.over = true;
        state.overReason = 'stranded';
        return events | EVENT_OVER;
      }
    } else {
      state.stranded = 0;
    }
    return events;
  }

  /**
   * Steer toward a point (and optionally hold there) for click-to-fly: the
   * same arrive behaviour the autopilot uses, with asteroid avoidance.
   */
  function steer(tx, ty, hold, tvx, tvy) {
    const cmd = arriveCommand(tx, ty, hold, tvx, tvy);
    const s = state.ship;
    for (const a of state.asteroids) {
      const dx = a.x - s.x;
      const dy = a.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 130 && d > 1) {
        const push = (130 - d) / 130;
        cmd.ax -= (dx / d) * push * 1.4;
        cmd.ay -= (dy / d) * push * 1.4;
      }
    }
    const m = Math.hypot(cmd.ax, cmd.ay);
    if (m > 1) { cmd.ax /= m; cmd.ay /= m; }
    return cmd;
  }

  function score() {
    return state.res.data + state.res.credits + state.surveyed * 50;
  }

  reset(1);
  return { state, reset, step, autopilot, steer, trade, score };
}
