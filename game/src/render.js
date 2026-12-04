// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 window is scaled to fit the browser and centred; the camera
// follows the ship across the 5200x3600 system. Flat canvas shapes, radial
// gradients for the sun and nebulae, canvas text for the HUD and panels.
import { PALETTE, SHIP, SUN, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const LOG_W = 304;
const MAP_W = 184;
const MAP_H = 128;

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let tradeButtons = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px system-ui, -apple-system, "Segoe UI", sans-serif`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 8);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.stroke();
  }

  function bar(x, y, w, h, frac, color, bg) {
    context.fillStyle = bg || 'rgba(255,255,255,0.14)';
    roundRect(x, y, w, h, 4);
    context.fill();
    if (frac > 0) {
      context.fillStyle = color;
      roundRect(x, y, Math.max(h, w * Math.min(1, frac)), h, 4);
      context.fill();
    }
  }

  function camera(state, screen, time) {
    if (screen === SCREEN_TITLE) {
      // Slow drift around the sun for the title backdrop.
      const cx = SUN.x - VIEW.width / 2 + Math.sin(time * 0.05) * 260;
      const cy = SUN.y - VIEW.height / 2 + Math.cos(time * 0.04) * 180;
      return { x: cx, y: cy };
    }
    const s = state.ship;
    return {
      x: Math.max(0, Math.min(WORLD.width - VIEW.width, s.x - VIEW.width / 2)),
      y: Math.max(0, Math.min(WORLD.height - VIEW.height, s.y - VIEW.height / 2)),
    };
  }

  function drawBackground(state, cam, time) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const n of state.nebulae) {
      const nx = n.x - cam.x;
      const ny = n.y - cam.y;
      if (nx < -n.r || nx > VIEW.width + n.r || ny < -n.r || ny > VIEW.height + n.r) continue;
      const g = context.createRadialGradient(nx, ny, 0, nx, ny, n.r);
      g.addColorStop(0, n.color);
      g.addColorStop(1, 'rgba(5,7,15,0)');
      context.globalAlpha = 0.5;
      context.fillStyle = g;
      context.fillRect(nx - n.r, ny - n.r, n.r * 2, n.r * 2);
      context.globalAlpha = 1;
    }
    for (const st of state.stars) {
      const sx = st.x - cam.x * (0.4 + st.layer * 0.6);
      const sy = st.y - cam.y * (0.4 + st.layer * 0.6);
      const wx = ((sx % VIEW.width) + VIEW.width) % VIEW.width;
      const wy = ((sy % VIEW.height) + VIEW.height) % VIEW.height;
      context.globalAlpha = 0.55 + 0.45 * Math.sin(time * 1.5 + st.tw);
      context.fillStyle = '#dfe8ff';
      context.beginPath();
      context.arc(wx, wy, st.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawSun(cam) {
    const x = SUN.x - cam.x;
    const y = SUN.y - cam.y;
    const glow = context.createRadialGradient(x, y, 0, x, y, SUN.radius * 3.2);
    glow.addColorStop(0, 'rgba(255, 214, 110, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 150, 60, 0.18)');
    glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
    context.fillStyle = glow;
    context.fillRect(x - SUN.radius * 3.2, y - SUN.radius * 3.2, SUN.radius * 6.4, SUN.radius * 6.4);
    const body = context.createRadialGradient(x - 20, y - 20, 10, x, y, SUN.radius);
    body.addColorStop(0, '#fff3c4');
    body.addColorStop(0.6, '#ffd66e');
    body.addColorStop(1, '#ff9a3c');
    context.fillStyle = body;
    context.beginPath();
    context.arc(x, y, SUN.radius, 0, Math.PI * 2);
    context.fill();
    text('MERIDIAN STAR', x, y + SUN.radius + 24, 13, PALETTE.muted, 'center');
  }

  function drawPlanet(p, cam, time) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const r = p.def.radius;
    if (x < -r - 90 || x > VIEW.width + r + 90 || y < -r - 90 || y > VIEW.height + r + 90) return;
    // Orbit path.
    context.strokeStyle = 'rgba(140,160,200,0.16)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(SUN.x - cam.x, SUN.y - cam.y, p.def.orbit, 0, Math.PI * 2);
    context.stroke();
    // Scan ring while the ship holds in range.
    if (p.scan > 0 && !p.surveyed) {
      context.strokeStyle = 'rgba(79,195,247,0.5)';
      context.setLineDash([6, 6]);
      context.beginPath();
      context.arc(x, y, r + SHIP.scanRangeExtra, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }
    // Atmosphere glow.
    const glow = context.createRadialGradient(x, y, r * 0.8, x, y, r * 1.5);
    glow.addColorStop(0, p.def.color + '44');
    glow.addColorStop(1, p.def.color + '00');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, r * 1.5, 0, Math.PI * 2);
    context.fill();
    // Body.
    const body = context.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    body.addColorStop(0, p.def.accent);
    body.addColorStop(0.45, p.def.color);
    body.addColorStop(1, p.def.dark);
    context.fillStyle = body;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
    // Gas giant bands.
    if (p.def.kind === 'Gas giant') {
      context.save();
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.clip();
      context.fillStyle = 'rgba(255,255,255,0.20)';
      for (let i = -2; i <= 2; i += 1) context.fillRect(x - r, y + i * r * 0.32 - 4, r * 2, 8);
      context.fillStyle = 'rgba(90,50,10,0.25)';
      context.fillRect(x - r, y - r * 0.12, r * 2, 7);
      context.restore();
      // Ring.
      context.strokeStyle = 'rgba(242,212,155,0.75)';
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(x, y, r * 1.7, r * 0.42, -0.25, 0, Math.PI * 2);
      context.stroke();
    }
    // Craters.
    context.fillStyle = 'rgba(0,0,0,0.22)';
    for (const c of p.craters) {
      const cx = x + Math.cos(c.a) * c.d * r;
      const cy = y + Math.sin(c.a) * c.d * r;
      context.beginPath();
      context.arc(cx, cy, c.r * r, 0, Math.PI * 2);
      context.fill();
    }
    // Survey marker.
    if (p.surveyed) {
      context.fillStyle = '#7ee081';
      context.beginPath();
      context.arc(x + r * 0.72, y - r * 0.72, 9, 0, Math.PI * 2);
      context.fill();
      text('✓', x + r * 0.72, y - r * 0.72 + 4.5, 12, '#06210a', 'center', '700');
    }
    // Label (clamped so it never runs off the screen's edge).
    const lx = Math.max(80, Math.min(VIEW.width - 80, x));
    text(p.def.name.toUpperCase(), lx, y - r - 26, 14, PALETTE.text, 'center', '700');
    text(p.surveyed ? `${p.def.kind} — charted` : p.def.kind, lx, y - r - 10, 12, p.surveyed ? '#7ee081' : PALETTE.muted, 'center');
    // Scan progress arc.
    if (p.scan > 0 && !p.surveyed) {
      context.strokeStyle = PALETTE.data;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(x, y, r + 14, -Math.PI / 2, -Math.PI / 2 + (p.scan / SHIP.scanSeconds) * Math.PI * 2);
      context.stroke();
      text(`SCANNING ${Math.round((p.scan / SHIP.scanSeconds) * 100)}%`, x, y + r + 30, 13, PALETTE.data, 'center', '700');
    }
  }

  function drawStation(st, cam, time) {
    const x = st.x - cam.x;
    const y = st.y - cam.y;
    const r = st.def.radius;
    if (x < -r - 80 || x > VIEW.width + r + 80 || y < -r - 80 || y > VIEW.height + r + 80) return;
    context.save();
    context.translate(x, y);
    context.rotate(st.spin);
    context.strokeStyle = '#8fa8d8';
    context.lineWidth = 6;
    context.beginPath();
    context.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = '#5a6f9e';
    context.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(Math.cos((i * Math.PI) / 2) * r * 0.78, Math.sin((i * Math.PI) / 2) * r * 0.78);
      context.stroke();
    }
    context.rotate(-st.spin);
    context.fillStyle = '#dfe8ff';
    context.beginPath();
    context.arc(0, 0, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(0, 0, 5, 0, Math.PI * 2);
    context.fill();
    context.restore();
    const blink = Math.sin(time * 4) > 0;
    context.fillStyle = blink ? '#ff5d5d' : '#7a2020';
    context.beginPath();
    context.arc(x + r * 0.7, y - r * 0.7, 4, 0, Math.PI * 2);
    context.fill();
    const lx = Math.max(90, Math.min(VIEW.width - 90, x));
    text(st.def.name.toUpperCase(), lx, y - r - 24, 14, PALETTE.text, 'center', '700');
    text('STATION — press E to dock', lx, y - r - 8, 12, PALETTE.muted, 'center');
  }

  function drawAsteroid(a, cam) {
    const x = a.x - cam.x;
    const y = a.y - cam.y;
    if (x < -60 || x > VIEW.width + 60 || y < -60 || y > VIEW.height + 60) return;
    context.save();
    context.translate(x, y);
    context.rotate(a.rot);
    context.fillStyle = '#6d5b47';
    context.beginPath();
    for (let i = 0; i < a.verts.length; i += 1) {
      const ang = (i / a.verts.length) * Math.PI * 2;
      const rr = a.size * a.verts[i];
      if (i === 0) context.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else context.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.arc(-a.size * 0.2, -a.size * 0.15, a.size * 0.25, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawShip(state, cam, time) {
    const s = state.ship;
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life * 1.6);
      context.fillStyle = '#ffb347';
      context.beginPath();
      context.arc(p.x - cam.x, p.y - cam.y, 3.2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    if (s.invuln > 0 && Math.floor(time * 10) % 2 === 0) return; // blink while invulnerable
    context.save();
    context.translate(x, y);
    context.rotate(s.angle);
    if (s.thrusting && s.fuel > 0) {
      const flick = 14 + Math.sin(time * 42) * 5;
      const flame = context.createLinearGradient(-12, 0, -12 - flick, 0);
      flame.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
      flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-12, -6);
      context.lineTo(-12 - flick, 0);
      context.lineTo(-12, 6);
      context.closePath();
      context.fill();
    }
    context.fillStyle = '#dfe8ff';
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-12, -11);
    context.lineTo(-6, 0);
    context.lineTo(-12, 11);
    context.closePath();
    context.fill();
    context.fillStyle = '#2a6fb0';
    context.beginPath();
    context.arc(4, 0, 4.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2c94c';
    context.fillRect(-13, -3, 4, 6);
    context.restore();
    // Scan beam.
    if (state.scanTarget) {
      const t = state.scanTarget;
      context.strokeStyle = 'rgba(79,195,247,0.7)';
      context.lineWidth = 2;
      context.setLineDash([8, 6]);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(t.x - cam.x, t.y - cam.y);
      context.stroke();
      context.setLineDash([]);
    }
  }

  function drawAnomaly(a, cam, time) {
    if (a.taken) return;
    const x = a.x - cam.x;
    const y = a.y - cam.y;
    if (x < -60 || x > VIEW.width + 60 || y < -60 || y > VIEW.height + 60) return;
    const pulse = 1 + Math.sin(time * 3 + a.phase) * 0.15;
    context.strokeStyle = 'rgba(242,201,76,0.8)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, 26 * pulse, 0, Math.PI * 2);
    context.stroke();
    context.save();
    context.translate(x, y);
    context.rotate(Math.PI / 4);
    context.fillStyle = PALETTE.gold;
    context.fillRect(-8, -8, 16, 16);
    context.restore();
    text('?', x, y + 5, 14, '#1a1200', 'center', '700');
    const lx = Math.max(70, Math.min(VIEW.width - 70, x));
    text('DERELICT PROBE', lx, y + 40, 11, PALETTE.gold, 'center');
  }

  function drawHud(state, screen) {
    const r = state.res;
    const s = state.ship;
    panel(12, 10, VIEW.width - 24, 46);
    // Fuel + hull bars.
    text('FUEL', 26, 26, 13, PALETTE.muted, 'left', '700');
    bar(72, 18, 110, 14, s.fuel / 100, s.fuel < 25 ? PALETTE.danger : PALETTE.fuel);
    text(`${Math.ceil(s.fuel)}`, 188, 26, 13, PALETTE.text, 'left', '700');
    text('HULL', 236, 26, 13, PALETTE.muted, 'left', '700');
    bar(282, 18, 110, 14, s.hull / 100, s.hull < 30 ? PALETTE.danger : PALETTE.hull);
    text(`${Math.ceil(s.hull)}`, 398, 26, 13, PALETTE.text, 'left', '700');
    // Resources.
    const items = [
      ['ORE', r.ore, PALETTE.ore], ['CRYSTAL', r.crystal, PALETTE.crystal],
      ['BIO', r.bio, PALETTE.bio], ['DATA', r.data, PALETTE.data],
      ['CREDITS', r.credits, PALETTE.credits],
    ];
    let x = 470;
    for (const [label, value, color] of items) {
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, 26, 5, 0, Math.PI * 2);
      context.fill();
      text(`${label} ${value}`, x + 10, 26, 14, PALETTE.text, 'left', '700');
      x += 10 + context.measureText(`${label} ${value}`).width + 26;
    }
    // Survey progress + clock.
    text(`SURVEY ${state.surveyed}/8`, VIEW.width - 190, 26, 14, state.surveyed >= 8 ? '#7ee081' : PALETTE.text, 'right', '700');
    text(fmtTime(state.time), VIEW.width - 26, 26, 14, PALETTE.muted, 'right');
    // Objective line.
    const objective = state.surveyed >= 8
      ? 'All 8 worlds charted — dock at PORT MERIDIAN to complete the Grand Survey.'
      : `Chart the 8 worlds of the Meridian system. ${state.surveyed}/8 done — fly close and hold still to scan.`;
    text(objective, VIEW.width / 2, 66, 13, state.surveyed >= 8 ? '#7ee081' : PALETTE.muted, 'center');
    // Out of fuel warning.
    if (s.fuel <= 0 && screen === SCREEN_PLAY && !state.docked) {
      const left = Math.max(0, 15 - state.stranded);
      text(`OUT OF FUEL — drifting! ${Math.ceil(left)}s to rescue window`, VIEW.width / 2, 96, 16, PALETTE.danger, 'center', '700');
    }
  }

  function wrapText(value, maxWidth, size) {
    context.font = `${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const words = value.split(' ');
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (context.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = w;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawLog(state) {
    const x = VIEW.width - LOG_W - 12;
    const y = 76;
    const entries = state.log.slice(-6);
    const lines = [];
    for (const e of entries) {
      // Body text starts at x+66, so it wraps inside the panel's right edge.
      const wrapped = wrapText(e.text, LOG_W - 78, 12);
      lines.push({ head: fmtTime(e.t), body: wrapped });
    }
    let total = 0;
    for (const l of lines) total += l.body.length;
    const h = 34 + total * 15 + 8;
    panel(x, y, LOG_W, h);
    text('DISCOVERY LOG', x + 12, y + 16, 13, PALETTE.log, 'left', '700');
    let ly = y + 34;
    for (const l of lines) {
      text(l.head, x + 12, ly, 12, PALETTE.muted, 'left');
      for (const b of l.body) {
        text(b, x + 66, ly, 12, PALETTE.text, 'left');
        ly += 15;
      }
    }
  }

  function drawMinimap(state, cam) {
    const x = VIEW.width - MAP_W - 12;
    const y = VIEW.height - MAP_H - 12;
    panel(x, y, MAP_W, MAP_H);
    const sx = (wx) => x + 6 + (wx / WORLD.width) * (MAP_W - 12);
    const sy = (wy) => y + 6 + (wy / WORLD.height) * (MAP_H - 12);
    context.fillStyle = '#ffd66e';
    context.beginPath();
    context.arc(sx(SUN.x), sy(SUN.y), 5, 0, Math.PI * 2);
    context.fill();
    for (const p of state.planets) {
      context.fillStyle = p.surveyed ? '#7ee081' : p.def.color;
      context.beginPath();
      context.arc(sx(p.x), sy(p.y), p.surveyed ? 4 : 3.5, 0, Math.PI * 2);
      context.fill();
    }
    for (const st of state.stations) {
      context.fillStyle = '#dfe8ff';
      context.fillRect(sx(st.x) - 3, sy(st.y) - 3, 6, 6);
    }
    for (const a of state.anomalies) {
      if (a.taken) continue;
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.arc(sx(a.x), sy(a.y), 2.5, 0, Math.PI * 2);
      context.fill();
    }
    // Viewport.
    context.strokeStyle = 'rgba(238,241,245,0.7)';
    context.lineWidth = 1;
    context.strokeRect(sx(cam.x), sy(cam.y), (VIEW.width / WORLD.width) * (MAP_W - 12), (VIEW.height / WORLD.height) * (MAP_H - 12));
    // Ship.
    context.fillStyle = '#ffffff';
    context.save();
    context.translate(sx(state.ship.x), sy(state.ship.y));
    context.rotate(state.ship.angle);
    context.beginPath();
    context.moveTo(6, 0);
    context.lineTo(-4, -4);
    context.lineTo(-4, 4);
    context.closePath();
    context.fill();
    context.restore();
    text('MERIDIAN SYSTEM', x + 6, y - 6, 11, PALETTE.muted, 'left', '700');
  }

  function drawHints(state) {
    const docked = state.docked;
    const hint = docked
      ? 'Docked — trade below, or press E to undock'
      : 'WASD / arrows: thrust · Click a world or a point: autopilot · E: dock · P: pause · M: mute';
    text(hint, 16, VIEW.height - 18, 13, PALETTE.muted, 'left');
  }

  function drawTrade(state) {
    const st = state.docked;
    if (!st) { tradeButtons = []; return; }
    const r = state.res;
    const s = state.ship;
    const w = 620;
    const h = 350;
    const x = (VIEW.width - w) / 2;
    // Bottom of the screen, so the station stays visible above the terminal.
    const y = VIEW.height - h - 12;
    panel(x, y, w, h);
    text(st.def.name.toUpperCase(), x + 24, y + 32, 20, PALETTE.text, 'left', '700');
    text('TRADE TERMINAL', x + w - 24, y + 32, 13, PALETTE.muted, 'right', '700');
    const cargoValue = r.ore * 12 + r.crystal * 20 + r.bio * 10;
    text(`Cargo: ${r.ore} ore · ${r.crystal} crystal · ${r.bio} bio — worth ${cargoValue} credits`, x + 24, y + 62, 14, PALETTE.text, 'left');
    text(`Credits ${r.credits}   Fuel ${Math.ceil(s.fuel)}/100   Hull ${Math.ceil(s.hull)}/100`, x + 24, y + 86, 14, PALETTE.text, 'left');
    const rows = [
      { key: '1', label: `Sell all cargo  (+${cargoValue} credits)`, action: 'sell-all', enabled: cargoValue > 0 },
      { key: '2', label: `Buy fuel +20  (−${Math.ceil(20 / 2)} credits)`, action: 'buy-fuel', enabled: r.credits >= 10 && s.fuel < 100 },
      { key: '3', label: `Repair hull +25  (−${25 * 2} credits)`, action: 'repair', enabled: r.credits >= 50 && s.hull < 100 },
      { key: 'E', label: 'Undock and fly on', action: 'undock', enabled: true },
    ];
    tradeButtons = [];
    let by = y + 116;
    for (const row of rows) {
      const enabled = row.enabled;
      context.fillStyle = enabled ? 'rgba(79,195,247,0.16)' : 'rgba(255,255,255,0.05)';
      roundRect(x + 24, by, w - 48, 40, 6);
      context.fill();
      context.strokeStyle = enabled ? PALETTE.data : PALETTE.panelEdge;
      context.stroke();
      text(`[${row.key}]`, x + 40, by + 20, 14, enabled ? PALETTE.data : PALETTE.muted, 'left', '700');
      text(row.label, x + 84, by + 20, 14, enabled ? PALETTE.text : PALETTE.muted, 'left');
      tradeButtons.push({ x: x + 24, y: by, w: w - 48, h: 40, action: row.action, enabled });
      by += 52;
    }
    text('Prices: ore 12 · crystal 20 · bio 10 · fuel 1 credit per 2 units · repair 2 credits per hull.', x + 24, y + h - 16, 12, PALETTE.muted, 'left');
  }

  function drawCenterPanel(title, lines, prompt, accent) {
    const w = 640;
    const lineH = 26;
    const h = 150 + lines.length * lineH;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    panel(x, y, w, h);
    text(title, VIEW.width / 2, y + 52, 34, accent || PALETTE.text, 'center', '800');
    let ly = y + 92;
    for (const line of lines) {
      text(line, VIEW.width / 2, ly, 16, PALETTE.text, 'center');
      ly += lineH;
    }
    if (prompt) text(prompt, VIEW.width / 2, y + h - 28, 14, PALETTE.muted, 'center');
  }

  function draw(state, screen, best, time, score) {
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.textBaseline = 'top';
    const cam = camera(state, screen, time);
    drawBackground(state, cam, time);
    drawSun(cam);
    for (const p of state.planets) drawPlanet(p, cam, time);
    for (const st of state.stations) drawStation(st, cam, time);
    for (const a of state.asteroids) drawAsteroid(a, cam);
    for (const a of state.anomalies) drawAnomaly(a, cam, time);
    drawShip(state, cam, time);
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(5,7,15,0.45)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
      text('STARLIGHT VOYAGE', VIEW.width / 2, 150, 58, PALETTE.text, 'center', '800');
      text('Chart the eight worlds of the Meridian system — then come home.', VIEW.width / 2, 228, 19, PALETTE.log, 'center');
      const lines = [
        'Fly with WASD or arrow keys — or click a world and the autopilot takes you there.',
        'Hold still inside a world\'s ring to scan it. Mind the asteroids, and your fuel.',
        'Dock at stations (E) to sell cargo, buy fuel and repair. Survey all 8 worlds,',
        'then dock at Port Meridian to complete the Grand Survey.',
      ];
      let ly = 300;
      for (const line of lines) {
        text(line, VIEW.width / 2, ly, 16, PALETTE.text, 'center');
        ly += 28;
      }
      const pulse = 0.6 + 0.4 * Math.sin(time * 3);
      context.globalAlpha = pulse;
      text('PRESS SPACE OR CLICK TO LAUNCH', VIEW.width / 2, 452, 20, PALETTE.gold, 'center', '700');
      context.globalAlpha = 1;
      if (best > 0) text(`Best score ${best}`, VIEW.width / 2, 500, 15, PALETTE.muted, 'center');
      return;
    }
    drawHud(state, screen);
    drawLog(state);
    drawMinimap(state, cam);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHints(state);
    if (state.docked && screen === SCREEN_PLAY) drawTrade(state);
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(5,7,15,0.6)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
      drawCenterPanel('PAUSED', ['The Meridian system waits.'], 'Press P to resume.', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      context.fillStyle = 'rgba(5,7,15,0.62)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
      const reason = state.overReason === 'sun'
        ? 'Lost to the fire of the Meridian star.'
        : state.overReason === 'stranded'
          ? 'Out of fuel, adrift among the stars.'
          : 'Hull breached — the Starlight is lost.';
      drawCenterPanel('MISSION LOST', [
        reason,
        `Worlds charted ${state.surveyed}/8 · Data ${state.res.data} · Credits ${state.res.credits} · Score ${score}`,
        best > 0 ? `Best score ${best}` : '',
      ].filter(Boolean), 'Press Space to fly again.', PALETTE.danger);
    } else if (screen === SCREEN_WIN) {
      context.fillStyle = 'rgba(5,7,15,0.55)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
      drawCenterPanel('GRAND SURVEY COMPLETE', [
        'All eight worlds of the Meridian system are charted.',
        `Time ${fmtTime(state.time)} · Data ${state.res.data} · Credits ${state.res.credits} · Score ${score}`,
        best > 0 ? `Best score ${best}` : '',
      ].filter(Boolean), 'Press Space to fly again.', '#7ee081');
    }
  }

  return {
    draw,
    /** Convert canvas CSS pixels to the 1280x720 view space. */
    toView(px, py) {
      const rect = canvas.getBoundingClientRect();
      return { x: (px / rect.width) * VIEW.width, y: (py / rect.height) * VIEW.height };
    },
    /** Convert a view-space point to world coordinates with the given camera. */
    toWorld(vx, vy, cam) {
      return { x: vx + cam.x, y: vy + cam.y };
    },
    cameraFor(state, screen, time) {
      return camera(state, screen, time);
    },
    tradeButtons() {
      return tradeButtons;
    },
  };
}
