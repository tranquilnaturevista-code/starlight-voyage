// Starlight Voyage — every tuning number and colour in one place.
// The camera shows a 1280x720 window onto a 5200x3600 star system; the
// renderer scales the window to the browser, so no rule below depends on
// the screen size.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 5200, height: 3600 };
export const SUN = { x: 2600, y: 1800, radius: 110 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 13,
  accel: 380,
  maxSpeed: 230,
  drag: 0.35, // velocity lost per second while coasting
  thrustFuel: 1.5, // fuel per second at full thrust
  idleFuel: 0.03,
  scanRangeExtra: 110, // scan works within planet radius + this
  scanSeconds: 4,
  dockRange: 110,
};

export const START = { fuel: 100, hull: 100, credits: 40 };

/** Original worlds of the Meridian system. orbit = distance from the sun. */
export const PLANETS = [
  { name: 'Virelia', kind: 'Jungle world', orbit: 480, radius: 34, color: '#3f9e5f', dark: '#1e5c34', accent: '#8fd6a4', data: 120, ore: 0, crystal: 0, bio: 6, blurb: 'Canopy seas and spore-lit rivers.' },
  { name: 'Thalassa Prime', kind: 'Ocean world', orbit: 640, radius: 40, color: '#3d8fd1', dark: '#144a7d', accent: '#9fd0f2', data: 140, ore: 2, crystal: 0, bio: 4, blurb: 'One endless ocean, storm-capped.' },
  { name: 'Cinderfall', kind: 'Lava world', orbit: 820, radius: 32, color: '#e25822', dark: '#7a2408', accent: '#ffb347', data: 130, ore: 8, crystal: 0, bio: 0, blurb: 'Rivers of molten rock, rich ore.' },
  { name: 'Glaciem', kind: 'Ice world', orbit: 1000, radius: 36, color: '#cfe8f5', dark: '#5d89a8', accent: '#ffffff', data: 110, ore: 0, crystal: 4, bio: 0, blurb: 'Frozen methane seas, crystal caves.' },
  { name: 'Khar Dune', kind: 'Desert world', orbit: 1180, radius: 38, color: '#d9b380', dark: '#8a6a3b', accent: '#f2ddb0', data: 120, ore: 5, crystal: 2, bio: 0, blurb: 'Dune seas hiding old riverbeds.' },
  { name: 'Zephyrus', kind: 'Gas giant', orbit: 1420, radius: 66, color: '#d8a35a', dark: '#8a5f2a', accent: '#f2d49b', data: 160, ore: 0, crystal: 6, bio: 0, blurb: 'Banded storms wider than moons.' },
  { name: 'Ferrum', kind: 'Barren metal world', orbit: 1620, radius: 30, color: '#9aa3ad', dark: '#4c545e', accent: '#d5dde6', data: 120, ore: 10, crystal: 0, bio: 0, blurb: 'Cratered iron plains, easy mining.' },
  { name: 'Nereid', kind: 'Crystal world', orbit: 1800, radius: 34, color: '#b678e0', dark: '#5b2a86', accent: '#e3c2ff', data: 180, ore: 0, crystal: 8, bio: 0, blurb: 'Singing crystal forests.' },
];

/** Stations. Port Meridian is home: survey everything, then dock here to win. */
export const STATIONS = [
  { name: 'Port Meridian', orbit: 950, angle: -Math.PI / 2, radius: 46 },
  { name: 'Outpost Kestrel', orbit: 1700, angle: 0.6, radius: 40 },
];

export const BELT = { inner: 1240, outer: 1420, count: 46 };
export const ANOMALIES = 5;

export const TRADE = {
  orePrice: 12, // credits per unit sold
  crystalPrice: 20,
  bioPrice: 10,
  fuelPrice: 1, // credits per 2 fuel
  repairPrice: 2, // credits per 1 hull
};

export const PRICES = { fuelPerCredit: 2 };

export const PALETTE = {
  backdrop: '#05070f',
  panel: 'rgba(10, 16, 32, 0.82)',
  panelEdge: '#2a3a5e',
  text: '#eef1f5',
  muted: '#8b93a3',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  hull: '#7ee081',
  danger: '#e5534b',
  ore: '#d98a4b',
  crystal: '#b678e0',
  bio: '#58c98a',
  data: '#4fc3f7',
  credits: '#f2c94c',
  log: '#a9c6e8',
};

/** Best score between visits (this browser only). */
export const BEST_KEY = 'starlight-voyage.best';

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
