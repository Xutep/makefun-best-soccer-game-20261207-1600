// Harbor Cup — rendering: the pitch, the crowd, the players, the HUD.
// One clear job: draw the whole match on the canvas, every frame.

import { COLORS, PITCH, PLAYER, TEAMS, VIEW, clamp } from './config.js';
import { pitchBounds } from './physics.js';
import { PHASE } from './match.js';

const CROWD_COLORS = [COLORS.standSeatA, COLORS.standSeatB, COLORS.standSeatC, COLORS.standSeatD];

// A fixed crowd: each seat's place and colour, so the stands do not shimmer.
function buildCrowd() {
  const seats = [];
  const rows = [
    { y: 26, count: 92 }, { y: 40, count: 96 }, { y: 54, count: 100 },
    { y: 596, count: 92 }, { y: 610, count: 96 }, { y: 624, count: 100 },
  ];
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      seats.push({
        x: 18 + (i + 0.5) * ((VIEW.width - 36) / row.count),
        y: row.y,
        color: CROWD_COLORS[(i * 7 + row.y) % CROWD_COLORS.length],
        phase: ((i * 37 + row.y * 11) % 100) / 100,
      });
    }
  }
  return seats;
}

const CROWD = buildCrowd();

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
  }

  draw(match) {
    const ctx = this.ctx;
    this.time += 1 / 60;
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    this._drawStands(match);
    this._drawPitch();
    this._drawPlayers(match);
    this._drawBall(match);
    this._drawConfetti(match);
    this._drawHud(match);
    if (match.phase === PHASE.TITLE) this._drawTitle(match);
    if (match.phase === PHASE.GOAL) this._drawGoalBanner(match);
    if (match.phase === PHASE.FULL_TIME) this._drawFullTime(match);
    if (match.paused) this._drawPaused();
  }

  _drawStands(match) {
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.stand;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const excitement = match.crowdExcitement;
    for (const seat of CROWD) {
      // The crowd bounces when excited — a wave that peaks after a goal.
      const bounce = Math.sin(this.time * 6 + seat.phase * Math.PI * 2) * 2.2 * excitement;
      ctx.fillStyle = seat.color;
      ctx.beginPath();
      ctx.arc(seat.x, seat.y + bounce, 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stand boards carry the harbour name, not a sponsor.
    ctx.fillStyle = '#e8b64c';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ HARBOR CUP ★  ·  SEAGULLS vs FOXES', VIEW.width / 2, 14);
  }

  _drawPitch() {
    const ctx = this.ctx;
    const b = pitchBounds();
    // Mowing stripes.
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 === 0 ? COLORS.grassA : COLORS.grassB;
      ctx.fillRect(PITCH.x + i * (PITCH.width / 10), PITCH.y, PITCH.width / 10, PITCH.height);
    }
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = PITCH.lineWidth;
    // Boundary, halfway line, centre circle and spot.
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.line;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(x0, PITCH.y + 92, dir * 118, PITCH.height - 184);
      ctx.strokeRect(x0, PITCH.y + 158, dir * 52, PITCH.height - 316);
      ctx.beginPath();
      ctx.arc(x0 + dir * 118, PITCH.y + PITCH.height / 2, 42, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      ctx.stroke();
      // Penalty spot.
      ctx.beginPath();
      ctx.arc(x0 + dir * 84, PITCH.y + PITCH.height / 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        ctx.beginPath();
        ctx.arc(x0, cy, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Goals: white frames standing off the line, with a net.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x0 + (dir < 0 ? -PITCH.goalDepth : 0), b.goalTop, PITCH.goalDepth, PITCH.goalWidth);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.strokeRect(x0 + (dir < 0 ? -PITCH.goalDepth : 0), b.goalTop, PITCH.goalDepth, PITCH.goalWidth);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      for (let i = 1; i < 5; i++) {
        const gx = x0 + dir * (PITCH.goalDepth * i) / 5;
        ctx.beginPath(); ctx.moveTo(gx, b.goalTop); ctx.lineTo(gx, b.goalBottom); ctx.stroke();
      }
      for (let j = 1; j < 6; j++) {
        const gy = b.goalTop + (PITCH.goalWidth * j) / 6;
        ctx.beginPath(); ctx.moveTo(x0 + (dir < 0 ? -PITCH.goalDepth : 0), gy); ctx.lineTo(x0 + (dir < 0 ? 0 : PITCH.goalDepth), gy); ctx.stroke();
      }
    }
  }

  _drawPlayers(match) {
    const ctx = this.ctx;
    for (const player of match.players) {
      const team = TEAMS[player.team];
      const isControlled = match.controlled === player && match.phase === PHASE.PLAYING;
      // Shadow, then the kit: a circle with the shirt number.
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(player.x + 2, player.y + 5, PLAYER.radius, PLAYER.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      if (isControlled) {
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y, PLAYER.radius + 6 + Math.sin(this.time * 5) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = team.color;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = team.dark;
      ctx.stroke();
      ctx.fillStyle = team.kit;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius - 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.dark;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.number), player.x, player.y + 0.5);
      // A charging shot shows as a ring filling around the shooter.
      if (player.kickCharge > 0) {
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(player.x, player.y, PLAYER.radius + 9, -Math.PI / 2, -Math.PI / 2 + player.kickCharge * Math.PI * 2);
        ctx.stroke();
      }
      // Stamina pips under the controlled player.
      if (isControlled) {
        const w = 44;
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(player.x - w / 2, player.y + PLAYER.radius + 8, w, 5);
        ctx.fillStyle = player.stamina > 30 ? '#69db7c' : '#ffa94d';
        ctx.fillRect(player.x - w / 2, player.y + PLAYER.radius + 8, w * (player.stamina / 100), 5);
      }
    }
  }

  _drawBall(match) {
    const ctx = this.ctx;
    const ball = match.ball;
    const lift = ball.z * 0.45; // a rising shot draws higher and smaller-shadowed
    ctx.fillStyle = COLORS.ballShadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, 8 - Math.min(3, ball.z * 0.01), 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - lift, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#212529';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Pentagon patches so the ball reads at speed.
    ctx.fillStyle = '#212529';
    ctx.beginPath();
    ctx.arc(ball.x - 1.5, ball.y - lift - 1, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 3, ball.y - lift + 2.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawConfetti(match) {
    const ctx = this.ctx;
    for (const piece of match.confetti) {
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.angle);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      ctx.restore();
    }
  }

  _drawHud(match) {
    const ctx = this.ctx;
    // Scoreboard bar above the pitch: names left and right, score and clock
    // kept apart so neither covers the other.
    const cx = VIEW.width / 2;
    ctx.fillStyle = COLORS.hudBg;
    ctx.beginPath();
    ctx.roundRect(cx - 210, 58, 420, 34, 8);
    ctx.fill();
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.color;
    ctx.fillText('SEAGULLS', cx - 165, 76);
    ctx.fillStyle = COLORS.hudText;
    ctx.fillText(`${match.score.home}  –  ${match.score.away}`, cx - 58, 76);
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(match.clockText(), cx + 58, 76);
    ctx.fillStyle = TEAMS.away.color;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('FOXES', cx + 165, 76);
    // Stamina + controls strip under the pitch.
    ctx.fillStyle = 'rgba(12,18,32,0.72)';
    ctx.beginPath();
    ctx.roundRect(PITCH.x, PITCH.y + PITCH.height + 8, PITCH.width, 26, 7);
    ctx.fill();
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const stamina = match.controlled ? Math.round(match.controlled.stamina) : 100;
    ctx.fillText(`STAMINA ${stamina}%`, PITCH.x + 14, PITCH.y + PITCH.height + 25);
    ctx.textAlign = 'right';
    ctx.fillText('WASD / arrows move · Shift sprint · hold Space shoot · click pass · P pause · M mute', PITCH.x + PITCH.width - 14, PITCH.y + PITCH.height + 25);
    // Latest event ticker, top-left in the stands where nothing covers it.
    const last = match.events[match.events.length - 1];
    if (last) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'italic 13px system-ui, sans-serif';
      ctx.fillText(last, 18, 14);
    }
  }

  _bannerBox(y, height) {
    const ctx = this.ctx;
    ctx.fillStyle = COLORS.banner;
    ctx.fillRect(0, y, VIEW.width, height);
  }

  _drawTitle(match) {
    const ctx = this.ctx;
    this._bannerBox(190, 220);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('HARBOR CUP', VIEW.width / 2, 250);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Harbor Seagulls  vs  Ember Foxes  ·  3-minute match', VIEW.width / 2, 288);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#ced4da';
    ctx.fillText('You are the Seagulls (teal). The ringed player is yours — it switches to the', VIEW.width / 2, 322);
    ctx.fillText('Seagull nearest the ball. Sprint with Shift, shoot with Space, pass by clicking.', VIEW.width / 2, 344);
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 19px system-ui, sans-serif';
    const pulse = 0.65 + Math.sin(this.time * 4) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillText('Press ENTER or click to kick off', VIEW.width / 2, 384);
    ctx.globalAlpha = 1;
    void match;
  }

  _drawGoalBanner(match) {
    const ctx = this.ctx;
    this._bannerBox(240, 120);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText('GOAL!', VIEW.width / 2, 292);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(`${TEAMS[match.goalScorer].fullName}  ·  ${match.score.home} – ${match.score.away}`, VIEW.width / 2, 330);
  }

  _drawFullTime(match) {
    const ctx = this.ctx;
    this._bannerBox(180, 240);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 46px system-ui, sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 240);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillText(`Seagulls ${match.score.home} – ${match.score.away} Foxes`, VIEW.width / 2, 292);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#ced4da';
    ctx.fillText(match.resultText(), VIEW.width / 2, 328);
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 18px system-ui, sans-serif';
    const pulse = 0.65 + Math.sin(this.time * 4) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillText('Press R to play again', VIEW.width / 2, 382);
    ctx.globalAlpha = 1;
  }

  _drawPaused() {
    const ctx = this.ctx;
    this._bannerBox(280, 60);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('PAUSED — press P to resume', VIEW.width / 2, 318);
  }
}
