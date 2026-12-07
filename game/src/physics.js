// Harbor Cup — physics: the ball, the players and every collision.
// One clear job: move things, keep them on the pitch, score goals.

import { BALL, PITCH, PLAYER, clamp, distance } from './config.js';

export function pitchBounds() {
  return {
    left: PITCH.x,
    right: PITCH.x + PITCH.width,
    top: PITCH.y,
    bottom: PITCH.y + PITCH.height,
    goalTop: PITCH.y + (PITCH.height - PITCH.goalWidth) / 2,
    goalBottom: PITCH.y + (PITCH.height + PITCH.goalWidth) / 2,
    centerY: PITCH.y + PITCH.height / 2,
  };
}

// A player: position, team, role, stamina, and who has the ball.
export function makePlayer(team, role, x, y, number) {
  return {
    team, role, number,
    x, y, vx: 0, vy: 0,
    homeX: x, homeY: y,
    stamina: PLAYER.staminaMax,
    tackleCooldown: 0,
    hasBall: false,
    kickCharge: 0,
    sprinting: false,
  };
}

export function makeBall(x, y) {
  return { x, y, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null };
}

// Step the ball one frame. Returns 'home' or 'away' when it crosses a goal
// line inside the posts, or null. A shot that rises (z > 0) still counts:
// the line is what matters, the height is for the eye only.
export function stepBall(ball, dt) {
  const b = pitchBounds();
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0) {
    ball.vz -= 1400 * dt; // gravity on a rising shot
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  const f = Math.pow(BALL.friction, dt * 60);
  ball.vx *= f;
  ball.vy *= f;
  if (Math.hypot(ball.vx, ball.vy) < 4) { ball.vx = 0; ball.vy = 0; }

  // Goal mouths: inside the posts the ball may cross the line.
  const inMouth = ball.y > b.goalTop && ball.y < b.goalBottom;
  if (ball.x - BALL.radius <= b.left && !inMouth) {
    ball.x = b.left + BALL.radius;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x + BALL.radius >= b.right && !inMouth) {
    ball.x = b.right - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y - BALL.radius <= b.top) {
    ball.y = b.top + BALL.radius;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y + BALL.radius >= b.bottom) {
    ball.y = b.bottom - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  // Crossed the line inside the mouth: a goal for the team attacking it.
  if (ball.x < b.left - PITCH.goalDepth) return 'away'; // home's goal conceded
  if (ball.x > b.right + PITCH.goalDepth) return 'home';
  return null;
}

// Move a player toward (tx, ty) at the given speed, keeping them in bounds.
export function movePlayer(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) { player.vx = 0; player.vy = 0; return; }
  const step = Math.min(d, speed * dt);
  player.x += (dx / d) * step;
  player.y += (dy / d) * step;
  player.vx = (dx / d) * speed;
  player.vy = (dy / d) * speed;
  const b = pitchBounds();
  player.x = clamp(player.x, b.left + PLAYER.radius, b.right - PLAYER.radius);
  player.y = clamp(player.y, b.top + PLAYER.radius, b.bottom - PLAYER.radius);
}

// Push two overlapping players apart so the pack never stacks.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const c = players[j];
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        c.x += nx * push; c.y += ny * push;
      }
    }
  }
}

// The ball sticks to its owner's boot while dribbling.
export function dribble(ball, owner) {
  const dirX = owner.vx;
  const dirY = owner.vy;
  const len = Math.hypot(dirX, dirY);
  const nx = len > 1 ? dirX / len : 1;
  const ny = len > 1 ? dirY / len : 0;
  ball.x = owner.x + nx * BALL.dribbleOffset;
  ball.y = owner.y + ny * BALL.dribbleOffset;
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
}

// Launch the ball from a player toward (tx, ty) at speed, with a little lift
// on hard shots so a shot visibly rises.
export function kickBall(ball, from, tx, ty, speed, lift = 0) {
  const dx = tx - from.x;
  const dy = ty - from.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.x = from.x + (dx / d) * (PLAYER.radius + BALL.radius + 2);
  ball.y = from.y + (dy / d) * (PLAYER.radius + BALL.radius + 2);
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.lastTouch = from;
}

// Who is nearest the ball, from a list of players?
export function nearestToBall(players, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return { player: best, distance: bestD };
}
