// Harbor Cup — team intelligence: chasing, marking, passing, shooting.
// One clear job: decide where every non-controlled player runs, each frame.

import { PLAYER, SHOOT, clamp, distance } from './config.js';
import { kickBall, movePlayer, nearestToBall, pitchBounds } from './physics.js';

// Where a player stands when their team does not have the ball: between
// their home spot and the ball, goal-side, so the shape holds.
function defensiveSpot(player, ball, bounds) {
  const t = 0.45;
  const x = player.homeX + (ball.x - player.homeX) * t;
  const y = player.homeY + (ball.y - player.homeY) * t;
  return { x: clamp(x, bounds.left + 20, bounds.right - 20), y };
}

// Where a team-mate runs when their team has the ball: push up the pitch
// into space ahead of the carrier, so a pass has somewhere to go.
function supportSpot(player, ball, attackDirection, bounds) {
  const ahead = player.homeX + attackDirection * 120;
  const x = clamp(ahead, bounds.left + 30, bounds.right - 30);
  const y = clamp(player.homeY + (ball.y - player.homeY) * 0.25, bounds.top + 30, bounds.bottom - 30);
  return { x, y };
}

// The goal the team attacks: its centre, for aiming shots.
export function attackGoalCenter(teamKey, bounds) {
  if (teamKey === 'home') return { x: bounds.right + 10, y: bounds.centerY };
  return { x: bounds.left - 10, y: bounds.centerY };
}

// How far a team is from scoring, in pixels from the ball to their goal.
function distanceToGoal(ball, teamKey, bounds) {
  const goal = attackGoalCenter(teamKey, bounds);
  return distance(ball.x, ball.y, goal.x, goal.y);
}

// Decide one AI player's move for this frame. `controlled` is the human's
// player (the AI never moves them). Returns nothing; moves the player and
// may kick the ball when the player owns it.
export function decidePlayer(player, context) {
  const { ball, players, controlled, dt, rng, onKick } = context;
  const bounds = pitchBounds();
  const teamKey = player.team;
  const attackDirection = teamKey === 'home' ? 1 : -1;
  const teamHasBall = ball.owner !== null && ball.owner.team === teamKey;
  const iHaveBall = ball.owner === player;
  const speed = PLAYER.walkSpeed;

  if (player.role === 'GK') {
    decideGoalkeeper(player, context, bounds);
    return;
  }

  if (iHaveBall) {
    // Carry it up the pitch; shoot when close, pass when pressed.
    const goal = attackGoalCenter(teamKey, bounds);
    const distGoal = distance(player.x, player.y, goal.x, goal.y);
    const nearestFoe = nearestToBall(players.filter((p) => p.team !== teamKey), ball);
    const pressed = nearestFoe.distance < 55;
    if (distGoal < 240 && Math.abs(player.y - bounds.centerY) < 130) {
      const wobble = (rng() - 0.5) * SHOOT.aimSpread * 2 * (distGoal / 240);
      const aimY = bounds.centerY + (rng() > 0.5 ? 42 : -42) + wobble * 60;
      kickBall(ball, player, goal.x, aimY, 560 + rng() * 60, 160 + rng() * 80);
      onKick(player, 'shoot');
      return;
    }
    if (pressed && rng() < 0.5) {
      const mate = bestPassTarget(player, players, attackDirection, bounds);
      if (mate) {
        kickBall(ball, player, mate.x, mate.y, 430, 0);
        onKick(player, 'pass');
        return;
      }
    }
    // Dribble toward goal, steering away from the nearest opponent.
    let tx = player.x + attackDirection * 120;
    let ty = bounds.centerY + (player.y - bounds.centerY) * 0.55;
    if (nearestFoe.player) {
      const away = player.y < nearestFoe.player.y ? -1 : 1;
      ty += away * 45;
    }
    movePlayer(player, tx, clamp(ty, bounds.top + 20, bounds.bottom - 20), speed * PLAYER.dribbleSpeedFactor, dt);
    return;
  }

  if (teamHasBall) {
    // Off the ball: run into space ahead of the carrier.
    const spot = supportSpot(player, ball, attackDirection, bounds);
    movePlayer(player, spot.x, spot.y, speed, dt);
    return;
  }

  // Defending: the closest outfield player presses the ball, the rest hold
  // a goal-side shape.
  const mates = players.filter((p) => p.team === teamKey && p.role !== 'GK');
  const chaser = nearestToBall(mates, ball).player;
  if (chaser === player) {
    movePlayer(player, ball.x, ball.y, speed * 1.04, dt);
  } else {
    const spot = defensiveSpot(player, ball, bounds);
    movePlayer(player, spot.x, spot.y, speed * 0.9, dt);
  }
}

function decideGoalkeeper(player, context, bounds) {
  const { ball, dt } = context;
  const goalLineX = player.team === 'home' ? bounds.left : bounds.right;
  const direction = player.team === 'home' ? 1 : -1; // stand just off the line
  const baseX = goalLineX + direction * 26;
  const ballNear = Math.abs(ball.x - goalLineX) < 260;
  // Track the ball along the line; rush a loose ball that rolls into the box.
  const targetY = clamp(ball.y, bounds.goalTop + 10, bounds.goalBottom - 10);
  const targetX = ballNear && ball.owner === null
    ? clamp(ball.x, Math.min(baseX, goalLineX + direction * 130), Math.max(baseX, goalLineX + direction * 130))
    : baseX;
  const speed = PLAYER.walkSpeed * 1.05;
  movePlayer(player, targetX, targetY, speed, dt);
  // A keeper who reaches a loose ball clears it up the pitch.
  if (ball.owner === null && distance(player.x, player.y, ball.x, ball.y) < PLAYER.controlRadius + 4) {
    const upfield = player.team === 'home' ? bounds.right - 120 : bounds.left + 120;
    kickBall(ball, player, upfield, bounds.centerY + (Math.random() - 0.5) * 160, 500, 120);
    context.onKick(player, 'clearance');
  }
}

// The best team-mate to pass to: the most open one ahead of the ball.
function bestPassTarget(player, players, attackDirection, bounds) {
  const mates = players.filter(
    (p) => p.team === player.team && p !== player && p.role !== 'GK',
  );
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const ahead = (mate.x - player.x) * attackDirection;
    const openness = 90 - Math.min(90, Math.abs(mate.y - player.y) * 0.3);
    const score = ahead * 0.8 + openness + (mate.role === 'FW' ? 40 : 0);
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}
