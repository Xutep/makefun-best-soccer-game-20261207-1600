// Harbor Cup — the match: clock, score, possession, stamina, celebrations.
// One clear job: own the state machine from title screen to full time.

import { BALL, FORMATION, MATCH, PASS, PITCH, PLAYER, SHOOT, TEAMS, clamp, distance, mulberry32 } from './config.js';
import { attackGoalCenter, decidePlayer } from './ai.js';
import { dribble, kickBall, makeBall, makePlayer, nearestToBall, pitchBounds, separatePlayers, stepBall } from './physics.js';

export const PHASE = {
  TITLE: 'title',
  PLAYING: 'playing',
  GOAL: 'goal',
  FULL_TIME: 'fulltime',
};

export class Match {
  constructor(rngSeed = 20261207) {
    this.rng = mulberry32(rngSeed);
    this.phase = PHASE.TITLE;
    this.clock = 0; // seconds played
    this.score = { home: 0, away: 0 };
    this.goalScorer = null;
    this.goalTimer = 0;
    this.kickoffTimer = 0;
    this.chargeTime = 0;
    this.message = '';
    this.messageTimer = 0;
    this.crowdExcitement = 0.25;
    this.confetti = [];
    this.events = []; // human-readable log, newest last
    this.paused = false;
    this.shotMode = null;
    this._setupTeams();
  }

  _setupTeams() {
    const bounds = pitchBounds();
    this.players = [];
    for (const [teamKey, team] of Object.entries(TEAMS)) {
      const dir = team.attackDirection;
      for (let i = 0; i < FORMATION.length; i++) {
        const spot = FORMATION[i];
        // Mirror the formation for the away team (they attack the other way).
        const fx = dir === 1 ? spot.x : 1 - spot.x;
        const x = PITCH.x + fx * PITCH.width;
        const y = PITCH.y + spot.y * PITCH.height;
        this.players.push(makePlayer(teamKey, spot.role, x, y, i + 1));
      }
    }
    this.ball = makeBall(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2);
    this.controlled = this.players.find((p) => p.team === 'home' && p.role === 'FW');
    this._resetPositions('home');
  }

  // Put every player back on their formation spot; the team named kicks off.
  _resetPositions(kickoffTeam) {
    const bounds = pitchBounds();
    for (const player of this.players) {
      const dir = TEAMS[player.team].attackDirection;
      const spot = FORMATION[player.number - 1];
      const fx = dir === 1 ? spot.x : 1 - spot.x;
      player.x = PITCH.x + fx * PITCH.width;
      player.y = PITCH.y + spot.y * PITCH.height;
      player.vx = 0; player.vy = 0;
      player.hasBall = false;
      player.kickCharge = 0;
      player.stamina = PLAYER.staminaMax;
    }
    this.ball.x = PITCH.x + PITCH.width / 2;
    this.ball.y = PITCH.y + PITCH.height / 2;
    this.ball.vx = 0; this.ball.vy = 0; this.ball.z = 0; this.ball.vz = 0;
    const kicker = this.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    this.ball.owner = kicker;
    kicker.hasBall = true;
    this.controlled = kickoffTeam === 'home'
      ? kicker
      : this.players.find((p) => p.team === 'home' && p.role === 'MF');
  }

  startMatch() {
    this.phase = PHASE.PLAYING;
    this.clock = 0;
    this.score = { home: 0, away: 0 };
    this.events = ['Kick-off! Seagulls vs Foxes.'];
    this._resetPositions('home');
    return 'whistle';
  }

  // The player nearest the ball on the home team is the one you control.
  _updateControlled() {
    if (this.ball.owner && this.ball.owner.team === 'home') {
      this.controlled = this.ball.owner;
      return;
    }
    const home = this.players.filter((p) => p.team === 'home');
    this.controlled = nearestToBall(home, this.ball).player;
  }

  // Steal: an opponent touching a dribbling ball wins it, with a cooldown so
  // possession cannot flicker every frame.
  _trySteals(dt) {
    const ball = this.ball;
    if (ball.owner) {
      const owner = ball.owner;
      for (const foe of this.players) {
        if (foe.team === owner.team || foe.tackleCooldown > 0) continue;
        if (distance(foe.x, foe.y, ball.x, ball.y) < PLAYER.stealRadius) {
          owner.hasBall = false;
          ball.owner = foe;
          foe.hasBall = true;
          foe.tackleCooldown = PLAYER.tackleCooldownSeconds;
          this.events.push(`${TEAMS[foe.team].name} win it back.`);
          return;
        }
      }
    } else {
      // A loose ball is won by the first player who reaches it.
      const { player, distance: d } = nearestToBall(this.players, ball);
      if (player && d < PLAYER.controlRadius) {
        ball.owner = player;
        player.hasBall = true;
      }
    }
    for (const p of this.players) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  }

  _celebrateGoal(scoringTeam) {
    const bounds = pitchBounds();
    this.crowdExcitement = 1;
    this.confetti = [];
    for (let i = 0; i < 160; i++) {
      this.confetti.push({
        x: PITCH.x + this.rng() * PITCH.width,
        y: PITCH.y + this.rng() * 60,
        vx: (this.rng() - 0.5) * 90,
        vy: 40 + this.rng() * 120,
        color: ['#ffd43b', '#19b8a6', '#f2762e', '#ffffff', '#4c6ef5'][i % 5],
        size: 3 + this.rng() * 5,
        spin: (this.rng() - 0.5) * 8,
        angle: this.rng() * Math.PI * 2,
      });
    }
  }

  _onGoal(scoringTeam) {
    this.score[scoringTeam] += 1;
    this.goalScorer = scoringTeam;
    this.phase = PHASE.GOAL;
    this.goalTimer = MATCH.goalCelebrationSeconds;
    this.ball.owner = null;
    const name = TEAMS[scoringTeam].fullName;
    this.events.push(`GOAL! ${name} — ${this.score.home}–${this.score.away}.`);
    this._celebrateGoal(scoringTeam);
    return 'goal';
  }

  // One frame of the match. `input` may be null (shot modes drive the state
  // directly). Returns a sound cue: 'whistle' | 'goal' | 'kick' | null.
  update(dt, input, sound) {
    if (this.paused) return null;
    if (this.phase === PHASE.TITLE || this.phase === PHASE.FULL_TIME) {
      this._updateConfetti(dt);
      return null;
    }
    if (this.phase === PHASE.GOAL) {
      this.goalTimer -= dt;
      this._updateConfetti(dt);
      this.crowdExcitement = Math.max(0.25, this.crowdExcitement - dt * 0.12);
      if (this.goalTimer <= 0) {
        this._resetPositions(this.goalScorer === 'home' ? 'away' : 'home');
        this.phase = PHASE.PLAYING;
        this.kickoffTimer = MATCH.kickoffPauseSeconds;
      }
      return null;
    }

    // PLAYING
    if (this.kickoffTimer > 0) {
      this.kickoffTimer -= dt;
      this._updateConfetti(dt);
      return null;
    }
    this.clock += dt;
    if (this.clock >= MATCH.durationSeconds) {
      this.clock = MATCH.durationSeconds;
      this.phase = PHASE.FULL_TIME;
      this.ball.owner = null;
      this.events.push('Full time!');
      return 'whistle';
    }

    const ball = this.ball;
    this._updateControlled();

    // --- the human's player ---
    const me = this.controlled;
    if (me && input) {
      const move = input.moveVector();
      const wantSprint = input.sprinting && me.stamina > 1 && (move.x !== 0 || move.y !== 0);
      let speed = PLAYER.walkSpeed;
      if (wantSprint) {
        speed = PLAYER.sprintSpeed;
        me.stamina = Math.max(0, me.stamina - PLAYER.sprintDrainPerSecond * dt);
        me.sprinting = true;
      } else {
        me.stamina = Math.min(PLAYER.staminaMax, me.stamina + PLAYER.staminaRegenPerSecond * dt);
        me.sprinting = false;
      }
      if (ball.owner === me) speed *= PLAYER.dribbleSpeedFactor;
      if (move.x !== 0 || move.y !== 0) {
        this._moveControlled(me, move, speed, dt);
      } else {
        me.vx = 0; me.vy = 0;
      }

      // Hold Space to charge a shot, release to shoot at the Foxes' goal.
      if (ball.owner === me) {
        if (input.shooting) {
          this.chargeTime = Math.min(SHOOT.chargeSeconds, this.chargeTime + dt);
          me.kickCharge = this.chargeTime / SHOOT.chargeSeconds;
        } else if (this.chargeTime > 0) {
          const power = SHOOT.minPower + (1 - SHOOT.minPower) * (this.chargeTime / SHOOT.chargeSeconds);
          const bounds = pitchBounds();
          const goal = attackGoalCenter('home', bounds);
          const spread = (this.rng() - 0.5) * SHOOT.aimSpread * 2;
          const aimY = bounds.centerY + (this.rng() > 0.5 ? 46 : -46) + spread * 120;
          me.hasBall = false;
          kickBall(ball, me, goal.x, aimY, BALL.minKickSpeed + (BALL.maxKickSpeed - BALL.minKickSpeed) * power, 140 * power);
          this.chargeTime = 0;
          me.kickCharge = 0;
          if (sound) sound.kick(power);
          this.events.push('Seagulls shoot!');
        }
        // Click to pass toward the click point, leading a team-mate.
        const click = input.consumeClick();
        if (click) {
          const mate = this._passTarget(me, click);
          if (mate) {
            me.hasBall = false;
            const leadX = mate.x + mate.vx * PASS.leadSeconds;
            const leadY = mate.y + mate.vy * PASS.leadSeconds;
            kickBall(ball, me, leadX, leadY, PASS.speed, 0);
            if (sound) sound.kick(0.4);
            this.events.push('Pass played.');
          }
        }
      }
    }

    // --- everyone else thinks ---
    const context = {
      ball, players: this.players, controlled: this.controlled, dt,
      rng: this.rng,
      onKick: (player, kind) => {
        if (sound && kind !== 'clearance') sound.kick(kind === 'shoot' ? 0.9 : 0.5);
        if (kind === 'shoot') this.events.push(`${TEAMS[player.team].name} shoot!`);
      },
    };
    for (const player of this.players) {
      if (player === this.controlled) continue;
      decidePlayer(player, context);
    }

    // --- the ball ---
    if (ball.owner) {
      dribble(ball, ball.owner);
    } else {
      const scorer = stepBall(ball, dt);
      if (scorer) {
        const cue = this._onGoal(scorer);
        if (sound) sound.cheer(1);
        return cue;
      }
    }
    this._trySteals(dt);
    separatePlayers(this.players);

    // Crowd excitement follows the ball: high near either goal.
    const bounds = pitchBounds();
    const nearGoal = Math.min(Math.abs(ball.x - bounds.left), Math.abs(ball.x - bounds.right));
    const target = nearGoal < 220 ? 0.8 : 0.3;
    this.crowdExcitement += (target - this.crowdExcitement) * dt * 0.8;
    this._updateConfetti(dt);
    return null;
  }

  _moveControlled(player, move, speed, dt) {
    // Kept in this file so the match owns the human's movement rules.
    const bounds = pitchBounds();
    player.x = clamp(player.x + move.x * speed * dt, bounds.left + PLAYER.radius, bounds.right - PLAYER.radius);
    player.y = clamp(player.y + move.y * speed * dt, bounds.top + PLAYER.radius, bounds.bottom - PLAYER.radius);
    player.vx = move.x * speed;
    player.vy = move.y * speed;
  }

  // Pick the team-mate nearest the click direction, so a click passes where
  // the player points instead of to a fixed team-mate.
  _passTarget(me, click) {
    const mates = this.players.filter((p) => p.team === 'home' && p !== me && p.role !== 'GK');
    if (mates.length === 0) return null;
    const dx = click.x - me.x;
    const dy = click.y - me.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const mx = mate.x - me.x;
      const my = mate.y - me.y;
      const mLen = Math.hypot(mx, my) || 1;
      const alignment = (mx * nx + my * ny) / mLen; // 1 = straight at the click
      const score = alignment * 2 - mLen / 500;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return bestScore > -0.5 ? best : mates[0];
  }

  _updateConfetti(dt) {
    for (const piece of this.confetti) {
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.vy += 60 * dt;
      piece.angle += piece.spin * dt;
    }
    this.confetti = this.confetti.filter((p) => p.y < PITCH.y + PITCH.height + 40);
  }

  // Clock text, MM:SS, counting up to 03:00.
  clockText() {
    const total = Math.floor(this.clock);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  resultText() {
    if (this.score.home > this.score.away) return 'Seagulls win the Harbor Cup!';
    if (this.score.away > this.score.home) return 'Foxes take it — run it back?';
    return 'Dead level — a Harbor classic.';
  }

  // --- scripted scenes for the screenshots (?shot=...) ---
  // These place the players and the ball with the game's own state, then let
  // the physics settle for a few steps, so each shot is a real render.
  applyShotMode(mode, seed) {
    this.shotMode = mode;
    this.rng = mulberry32(seed || 7);
    const bounds = pitchBounds();
    if (mode === 'start') {
      this.phase = PHASE.TITLE;
      this._resetPositions('home');
      return;
    }
    if (mode === 'play') {
      this.phase = PHASE.PLAYING;
      this.clock = 74; // 01:14, second half of the action
      this.score = { home: 1, away: 0 };
      this._resetPositions('home');
      // A live moment: the Seagulls' forward carries the ball toward the
      // Foxes' box, a defender closing in, the keeper set.
      const fw = this.players.find((p) => p.team === 'home' && p.role === 'FW');
      const mf = this.players.find((p) => p.team === 'home' && p.role === 'MF');
      const df = this.players.find((p) => p.team === 'away' && p.role === 'DF' && p.y > bounds.centerY);
      const gk = this.players.find((p) => p.team === 'away' && p.role === 'GK');
      fw.x = bounds.right - 250; fw.y = bounds.centerY - 30;
      mf.x = bounds.right - 380; mf.y = bounds.centerY + 90;
      df.x = bounds.right - 190; df.y = bounds.centerY + 10;
      gk.x = bounds.right - 30; gk.y = bounds.centerY + 18;
      this.ball.owner = fw;
      fw.hasBall = true;
      this.controlled = fw;
      fw.vx = 160; fw.vy = -20;
      this.crowdExcitement = 0.85;
      return;
    }
    if (mode === 'end') {
      this.phase = PHASE.FULL_TIME;
      this.clock = MATCH.durationSeconds;
      this.score = { home: 2, away: 1 };
      this._resetPositions('home');
      this.ball.owner = null;
      this.ball.x = PITCH.x + PITCH.width / 2;
      this.ball.y = PITCH.y + PITCH.height / 2;
      this.events.push('Full time! Seagulls 2–1 Foxes.');
      return;
    }
    if (mode === 'goal') {
      this.phase = PHASE.GOAL;
      this.goalScorer = 'home';
      this.score = { home: 2, away: 1 };
      this.goalTimer = 2.2;
      this._resetPositions('home');
      this.ball.owner = null;
      this.ball.x = bounds.right - 8;
      this.ball.y = bounds.centerY;
      this._celebrateGoal('home');
      return;
    }
  }
}
