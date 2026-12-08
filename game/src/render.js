// Drawing only: the match state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. Everything is drawn with canvas
// shapes and text: the stands and crowd, the striped pitch with its markings, the goals
// with nets, the players in their kits, the ball with its shadow, and the scoreboard.

import { FIELD, FONT, PALETTE, PITCH, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { HOME, AWAY, teamOf } from './teams.js';
import { clockText, PHASE_GOAL, PHASE_KICKOFF, PHASE_OVER, PHASE_RESTART } from './match.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Fictional sponsors on the boards around the pitch — invented names, no real brands. */
const BOARDS = [
  { text: 'MEADOW MILK', color: '#f4f6f0', bg: '#1f9d55' },
  { text: 'GREENFIELD BAKERY', color: '#1a2b1f', bg: '#ffd166' },
  { text: 'RIVER TAXIS', color: '#f4f6f0', bg: '#d64545' },
  { text: 'SUNDAY LEAGUE', color: '#f4f6f0', bg: '#2b6cb0' },
  { text: 'HILLTOP SEEDS', color: '#1a2b1f', bg: '#7ee081' },
];

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('');
  const clockLabel = cachedLabel('');
  const fonts = new Map();

  // The crowd: fixed seats with a colour and a bounce phase, so the stands look the same
  // every frame and only the bounce follows the excitement.
  const crowdRandom = createRandom(20261207);
  const crowd = [];
  function fillCrowd(x0, y0, x1, y1, stepX, stepY) {
    for (let y = y0; y < y1; y += stepY) {
      for (let x = x0; x < x1; x += stepX) {
        crowd.push({
          x: x + crowdRandom.range(-4, 4),
          y: y + crowdRandom.range(-3, 3),
          r: crowdRandom.range(2.2, 3.6),
          color: crowdRandom.pick(PALETTE.crowd),
          phase: crowdRandom.range(0, Math.PI * 2),
        });
      }
    }
  }
  fillCrowd(14, 14, 1266, 82, 19, 18);
  fillCrowd(14, 638, 1266, 706, 19, 18);
  fillCrowd(14, 110, 82, 610, 19, 18);
  fillCrowd(1198, 110, 1266, 610, 19, 18);

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function circle(x, y, radius, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawStands(state, time) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // The stands' edge: a walkway ring around the boards.
    context.fillStyle = PALETTE.standEdge;
    context.fillRect(0, 0, FIELD.width, PITCH.y0 - 18);
    context.fillRect(0, PITCH.y1 + 18, FIELD.width, FIELD.height - PITCH.y1 - 18);
    context.fillRect(0, PITCH.y0, PITCH.x0 - 18, PITCH.y1 - PITCH.y0);
    context.fillRect(PITCH.x1 + 18, PITCH.y0, FIELD.width - PITCH.x1 - 18, PITCH.y1 - PITCH.y0);
    // The crowd, bouncing harder when the excitement is up.
    const excitement = state ? state.crowdExcitement : 0.25;
    for (const person of crowd) {
      const bounce = Math.max(0, Math.sin(time * 9 + person.phase)) * excitement * 6;
      circle(person.x, person.y - bounce, person.r, person.color);
    }
    // Advertising boards between the stands and the pitch.
    const boardHeight = 16;
    let boardIndex = 0;
    for (let x = PITCH.x0; x < PITCH.x1; x += 148) {
      const board = BOARDS[boardIndex % BOARDS.length];
      boardIndex += 1;
      context.fillStyle = board.bg;
      context.fillRect(x, PITCH.y0 - boardHeight - 2, 146, boardHeight);
      context.fillRect(x, PITCH.y1 + 2, 146, boardHeight);
      text(board.text, x + 73, PITCH.y0 - boardHeight + 11.5, 10, board.color, 'center', '700');
      text(board.text, x + 73, PITCH.y1 + boardHeight + 0.5, 10, board.color, 'center', '700');
    }
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x0 + (i * (PITCH.x1 - PITCH.x0)) / stripes, PITCH.y0, (PITCH.x1 - PITCH.x0) / stripes + 1, PITCH.y1 - PITCH.y0);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2.5;
    context.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo((PITCH.x0 + PITCH.x1) / 2, PITCH.y0);
    context.lineTo((PITCH.x0 + PITCH.x1) / 2, PITCH.y1);
    context.stroke();
    context.beginPath();
    context.arc((PITCH.x0 + PITCH.x1) / 2, (PITCH.y0 + PITCH.y1) / 2, PITCH.centreRadius, 0, Math.PI * 2);
    context.stroke();
    circle((PITCH.x0 + PITCH.x1) / 2, (PITCH.y0 + PITCH.y1) / 2, 4, PALETTE.line);
    // Penalty boxes, six-yard boxes, spots and arcs, both ends.
    for (const left of [true, false]) {
      const gx = left ? PITCH.x0 : PITCH.x1;
      const dir = left ? 1 : -1;
      context.strokeRect(left ? gx : gx - PITCH.boxDepth, PITCH.boxTop, PITCH.boxDepth, PITCH.boxBottom - PITCH.boxTop);
      context.strokeRect(left ? gx : gx - PITCH.sixYardDepth, PITCH.sixYardTop, PITCH.sixYardDepth, PITCH.sixYardBottom - PITCH.sixYardTop);
      circle(gx + dir * PITCH.penaltySpotOffset, (PITCH.y0 + PITCH.y1) / 2, 3.5, PALETTE.line);
      context.beginPath();
      context.arc(gx + dir * PITCH.penaltySpotOffset, (PITCH.y0 + PITCH.y1) / 2, 62, left ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, left ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      context.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, start] of [
      [PITCH.x0, PITCH.y0, 0], [PITCH.x1, PITCH.y0, Math.PI / 2],
      [PITCH.x1, PITCH.y1, Math.PI], [PITCH.x0, PITCH.y1, -Math.PI / 2],
    ]) {
      context.beginPath();
      context.arc(cx, cy, PITCH.cornerRadius, start, start + Math.PI / 2);
      context.stroke();
    }
  }

  function drawGoal(left) {
    const gx = left ? PITCH.x0 : PITCH.x1;
    const dir = left ? -1 : 1;
    const top = PITCH.goalMouthTop;
    const bottom = PITCH.goalMouthBottom;
    // The net, a shallow box behind the line.
    context.fillStyle = 'rgba(255,255,255,0.10)';
    context.fillRect(left ? gx - PITCH.goalDepth : gx, top, PITCH.goalDepth, bottom - top);
    context.strokeStyle = PALETTE.goalNet;
    context.lineWidth = 1;
    for (let x = 0; x <= PITCH.goalDepth; x += 7) {
      context.beginPath();
      context.moveTo(gx + dir * x, top);
      context.lineTo(gx + dir * x, bottom);
      context.stroke();
    }
    for (let y = top; y <= bottom; y += 9) {
      context.beginPath();
      context.moveTo(gx, y);
      context.lineTo(gx + dir * PITCH.goalDepth, y);
      context.stroke();
    }
    // The posts and crossbar.
    context.fillStyle = PALETTE.goalFrame;
    context.fillRect(gx - 3, top - 3, 6, 8);
    context.fillRect(gx - 3, bottom - 5, 6, 8);
    context.fillRect(left ? gx - PITCH.goalDepth : gx, top - 3, PITCH.goalDepth, 3);
    context.fillRect(left ? gx - PITCH.goalDepth : gx, bottom, PITCH.goalDepth, 3);
    context.fillRect(left ? gx - PITCH.goalDepth - 3 : gx + PITCH.goalDepth - 3, top - 3, 6, bottom - top + 6);
  }

  function drawPlayer(player) {
    const team = TEAMS[player.team];
    // Shadow on the grass.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(player.x + 2, player.y + 4, 14, 6, 0, 0, Math.PI * 2);
    context.fill();
    // The controlled player gets a ring and a little arrow above.
    if (player.controlled) {
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(player.x, player.y, 20, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = PALETTE.accent;
      context.beginPath();
      context.moveTo(player.x, player.y - 30);
      context.lineTo(player.x - 6, player.y - 40);
      context.lineTo(player.x + 6, player.y - 40);
      context.closePath();
      context.fill();
    }
    // Body: the kit, a trim ring, and the shirt number.
    const stretch = player.diving > 0 ? 1 + player.diving * 0.5 : 1;
    context.fillStyle = team.shirt;
    context.beginPath();
    context.ellipse(player.x, player.y, 13 * stretch, 13, player.dirX >= 0 ? 0 : 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = team.shirtTrim;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(player.x, player.y, 12, 0, Math.PI * 2);
    context.stroke();
    text(String(player.number), player.x, player.y + 4, 11, team.number, 'center', '800');
    // Facing tick, so a dribbling player reads as heading somewhere.
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(player.x + player.dirX * 13, player.y + player.dirY * 13);
    context.lineTo(player.x + player.dirX * 18, player.y + player.dirY * 18);
    context.stroke();
    // Stamina bar under the controlled player, green to red as it empties.
    if (player.controlled) {
      const width = 34;
      const ratio = player.stamina / 100;
      context.fillStyle = 'rgba(0,0,0,0.45)';
      context.fillRect(player.x - width / 2, player.y + 18, width, 5);
      context.fillStyle = ratio > 0.5 ? '#7ee081' : ratio > 0.22 ? '#ffd166' : '#e5534b';
      context.fillRect(player.x - width / 2, player.y + 18, width * ratio, 5);
    }
  }

  function drawBall(ball) {
    // The shadow stays on the grass; the ball rises above it, growing a touch as it climbs.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x + 2, ball.y + 3, 8, 4, 0, 0, Math.PI * 2);
    context.fill();
    const lift = ball.z;
    const scale = 1 + lift / 260;
    const x = ball.x;
    const y = ball.y - lift;
    circle(x, y, BALL_RADIUS * scale, PALETTE.ball);
    context.fillStyle = PALETTE.ballMark;
    circle(x - 2.5 * scale, y - 1 * scale, 1.8 * scale, PALETTE.ballMark);
    circle(x + 3 * scale, y + 2 * scale, 1.5 * scale, PALETTE.ballMark);
    circle(x + 1 * scale, y - 3.5 * scale, 1.4 * scale, PALETTE.ballMark);
    context.strokeStyle = 'rgba(30,41,59,0.55)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, y, BALL_RADIUS * scale, 0, Math.PI * 2);
    context.stroke();
  }

  const BALL_RADIUS = 7;

  function drawParticles(state) {
    for (const p of state.particles) {
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
    }
  }

  function drawHud(state, muted) {
    const width = 460;
    const x = (FIELD.width - width) / 2;
    const y = 10;
    context.fillStyle = PALETTE.hudPanel;
    context.beginPath();
    context.roundRect(x, y, width, 44, 8);
    context.fill();
    // Team chips and the score, then the clock.
    context.fillStyle = TEAMS[HOME].shirt;
    context.fillRect(x + 14, y + 12, 18, 18);
    text(TEAMS[HOME].short, x + 40, y + 27, 19, PALETTE.hudText, 'left', '800');
    text(String(state.score.home), x + 108, y + 28, 22, PALETTE.hudText, 'center', '800');
    text(String(state.score.away), x + width - 108, y + 28, 22, PALETTE.hudText, 'center', '800');
    text(TEAMS[AWAY].short, x + width - 40, y + 27, 19, PALETTE.hudText, 'right', '800');
    context.fillStyle = TEAMS[AWAY].shirt;
    context.fillRect(x + width - 32, y + 12, 18, 18);
    // The clock sits in the middle of the bar.
    text(clockLabel(clockText(state)), x + width / 2, y + 27, 19, PALETTE.accent, 'center', '800');
    // Hints along the bottom, out of the way of play.
    context.textBaseline = 'alphabetic';
    text('WASD / arrows move · Shift sprint · Space pass · K shoot · click pass, right-click shoot · P pause' + (muted ? ' · M unmute' : ' · M mute'), FIELD.width / 2, FIELD.height - 12, 14, PALETTE.hudMuted, 'center');
  }

  function drawBanner(state) {
    if (state.phase !== PHASE_GOAL || state.goalTeam === null) return;
    const team = TEAMS[state.goalTeam];
    context.fillStyle = 'rgba(10,18,13,0.45)';
    context.fillRect(0, FIELD.height / 2 - 92, FIELD.width, 150);
    text('GOAL!', FIELD.width / 2, FIELD.height / 2 - 8, 84, PALETTE.banner, 'center', '900');
    text(`${team.name}  ${state.score.home} – ${state.score.away}`, FIELD.width / 2, FIELD.height / 2 + 38, 26, PALETTE.hudText, 'center', '700');
  }

  function drawKickoffNote(state) {
    if (state.phase === PHASE_KICKOFF) {
      text('KICK OFF', FIELD.width / 2, 120, 30, PALETTE.hudText, 'center', '800');
      text(`${TEAMS[state.kickoffTeam].name} to start`, FIELD.width / 2, 150, 18, PALETTE.hudMuted, 'center');
    } else if (state.phase === PHASE_RESTART && state.restart) {
      text(state.restart.kind === 'throw-in' ? 'THROW-IN' : 'GOAL KICK', FIELD.width / 2, 120, 26, PALETTE.hudText, 'center', '800');
      text(TEAMS[state.restart.team].name, FIELD.width / 2, 148, 18, PALETTE.hudMuted, 'center');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.hudText, 'center', '900');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.hudMuted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.accent, 'center', '700');
  }

  const TITLE_LINES = [
    'Greenfield Rovers vs Riverside United — a 5-a-side Sunday League match.',
    'Three minutes on the clock. Most goals wins.',
    'Move with WASD or arrows. Hold Shift to sprint — watch your stamina.',
    'Space passes, K shoots, left-click passes toward the click,',
    'right-click shoots toward the click. P pauses, M mutes.',
    '',
  ];
  const PAUSED_LINES = ['The match waits for you.'];
  const OVER_LINES = ['', '', '', ''];

  /** Paint one frame: stands, pitch, players, ball, HUD, and the panel for the screen. */
  function draw(state, screen, best, muted) {
    const time = performance.now() / 1000;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state, time);
    drawPitch();
    drawGoal(true);
    drawGoal(false);
    // Players sorted by y so nearer ones draw over further ones; the ball over all.
    const sorted = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of sorted) drawPlayer(player);
    drawBall(state.ball);
    drawParticles(state);
    drawHud(state, muted);
    drawKickoffNote(state);
    drawBanner(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = best ? `Best result: ${best}` : 'First match of the day — make it count.';
      drawPanel('GREENFIELD ROVERS', TITLE_LINES, 'Press Enter or click to kick off');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const homeWon = state.score.home > state.score.away;
      const drawn = state.score.home === state.score.away;
      OVER_LINES[0] = `Full time: ${TEAMS[HOME].name} ${state.score.home} – ${state.score.away} ${TEAMS[AWAY].name}`;
      OVER_LINES[1] = drawn ? 'A draw — honours even at Greenfield Park.' : homeWon ? 'Greenfield Rovers win! The home crowd goes home happy.' : 'Riverside United take it. Win it back next time.';
      OVER_LINES[2] = `Shots: ${state.shots.home} – ${state.shots.away}    Passes: ${state.passes.home} – ${state.passes.away}`;
      OVER_LINES[3] = best ? `Best result: ${best}` : '';
      drawPanel('FULL TIME', OVER_LINES, 'Press Enter or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Convert a pointer event's client coordinates into the game's 1280x720 space. */
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (clientX - rect.left) / rect.width * FIELD.width,
        y: (clientY - rect.top) / rect.height * FIELD.height,
      };
    },
  };
}
