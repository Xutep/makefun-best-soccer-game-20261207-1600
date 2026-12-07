// Harbor Cup — configuration: pitch, teams, tuning and colours.
// One clear job: every number the rest of the game reads lives here.

export const VIEW = { width: 960, height: 640 };

export const PITCH = {
  // The green rectangle, inside the stands.
  x: 70, y: 74, width: 820, height: 480,
  goalDepth: 26, goalWidth: 150,
  lineWidth: 3,
};

export const MATCH = {
  // A full match lasts three minutes of game clock, then it ends.
  durationSeconds: 180,
  goalCelebrationSeconds: 3.0,
  kickoffPauseSeconds: 1.2,
};

export const BALL = {
  radius: 7,
  friction: 0.985, // velocity kept per 60fps step
  maxSpeed: 620,
  dribbleOffset: 16,
  minKickSpeed: 240,
  maxKickSpeed: 640,
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 175,
  sprintSpeed: 258,
  dribbleSpeedFactor: 0.82,
  staminaMax: 100,
  sprintDrainPerSecond: 34,
  staminaRegenPerSecond: 16,
  tackleCooldownSeconds: 0.7,
  controlRadius: 22, // how close a player must be to own the ball
  stealRadius: 19,
};

export const SHOOT = {
  chargeSeconds: 0.9, // hold Space this long for a full-power shot
  minPower: 0.35,
  aimSpread: 0.16, // radians of wobble on a shot, less when close
};

export const PASS = {
  speed: 430,
  leadSeconds: 0.35, // pass ahead of a running team-mate
};

// Two original clubs. The Seagulls (teal) are the player's team and attack
// the right-hand goal; the Foxes (ember orange) are the AI and attack left.
export const TEAMS = {
  home: {
    key: 'home',
    name: 'Seagulls',
    fullName: 'Harbor Seagulls',
    shortName: 'SEA',
    color: '#19b8a6',
    dark: '#0d7a6e',
    kit: '#e8fffb',
    attackDirection: 1, // toward +x
    goalX: 'left',
  },
  away: {
    key: 'away',
    name: 'Foxes',
    fullName: 'Ember Foxes',
    shortName: 'FOX',
    color: '#f2762e',
    dark: '#b34a12',
    kit: '#fff3e6',
    attackDirection: -1, // toward -x
    goalX: 'right',
  },
};

// Starting formation (fractions of the pitch, from each team's own goal).
// Roles: GK, DF, DF, MF, FW.
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.26, y: 0.28 },
  { role: 'DF', x: 0.26, y: 0.72 },
  { role: 'MF', x: 0.52, y: 0.5 },
  { role: 'FW', x: 0.72, y: 0.5 },
];

export const COLORS = {
  grassA: '#3da33f',
  grassB: '#359738',
  line: 'rgba(255,255,255,0.92)',
  stand: '#2b2f45',
  standSeatA: '#e8b64c',
  standSeatB: '#4c6ef5',
  standSeatC: '#e8590c',
  standSeatD: '#f3f0e6',
  hudBg: 'rgba(12,18,32,0.88)',
  hudText: '#ffffff',
  ball: '#f8f9fa',
  ballShadow: 'rgba(0,0,0,0.28)',
  banner: 'rgba(10,14,28,0.82)',
};

// Deterministic random numbers, so a screenshot seed replays the same scene.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
