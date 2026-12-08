// The match itself: the clock, kickoffs, goals, restarts, control switching, stamina and
// the crowd. One `step` advances the whole world by 1/60 s from the human's input and the
// AI's commands, and reports what happened as events the main loop turns into sound.

import {
  BALL, GOAL_CELEBRATION_SECONDS, MATCH_SECONDS, PALETTE, PITCH,
  PLAYER, RESTART_PAUSE_SECONDS, STAMINA, STEP,
} from './config.js';
import { createRandom } from './random.js';
import { createTeams, HOME, AWAY, attackDirection, defendingGoal } from './teams.js';
import {
  checkOutOfPlay, clampPlayer, dribbleBall, passBall, shootBall, stepBall,
  tryTackle, tryTrap, OUT_GOAL_HOME, OUT_GOAL_AWAY, OUT_THROW_IN, OUT_GOAL_KICK,
} from './physics.js';
import { aiCommand, choosePassTarget, chooseShotAim } from './ai.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_RESTART = 'restart';
export const PHASE_OVER = 'over';

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function createMatch(seed) {
  const random = createRandom(seed);
  const players = createTeams(random);
  const state = {
    random,
    players,
    ball: {
      x: (PITCH.x0 + PITCH.x1) / 2, y: (PITCH.y0 + PITCH.y1) / 2, z: 0,
      vx: 0, vy: 0, vz: 0, owner: null, lastTouch: HOME, receiver: null, shot: false,
    },
    timeLeft: MATCH_SECONDS,
    score: { home: 0, away: 0 },
    shots: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
    phase: PHASE_KICKOFF,
    phaseTimer: 1.1,
    kickoffTeam: HOME,
    goalTeam: null,
    goalScorer: null,
    restart: null,
    controlledId: 4,
    crowdExcitement: 0.25,
    particles: [],
    events: [],
    startedAt: 0,
  };
  placeKickoff(state, HOME);
  return state;
}

/** Line both teams up and give the kicking-off team's striker the ball at the centre spot. */
export function placeKickoff(state, team) {
  const { players, ball } = state;
  for (const player of players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.dirX = attackDirection(player.team);
    player.dirY = 0;
    player.diving = 0;
    player.stamina = Math.max(player.stamina, 70);
  }
  const striker = players.find((p) => p.team === team && p.role === 'fw');
  const midfielder = players.find((p) => p.team === team && p.role === 'mf');
  const centreX = (PITCH.x0 + PITCH.x1) / 2;
  const centreY = (PITCH.y0 + PITCH.y1) / 2;
  striker.x = centreX - attackDirection(team) * 26;
  striker.y = centreY + 8;
  midfielder.x = centreX - attackDirection(team) * 26;
  midfielder.y = centreY - 52;
  ball.x = centreX;
  ball.y = centreY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = striker;
  ball.lastTouch = team;
  ball.receiver = null;
  ball.shot = false;
  dribbleBall(ball, striker);
  state.kickoffTeam = team;
  state.phase = PHASE_KICKOFF;
  state.phaseTimer = 1.1;
}

/** The player the human controls: the carrier when home has the ball, else the nearest outfielder to it. */
export function pickControlled(state) {
  const { ball, players } = state;
  const home = players.filter((p) => p.team === HOME && p.role !== 'gk');
  if (ball.owner && ball.owner.team === HOME) return ball.owner;
  let best = home[0];
  let bestDistance = Infinity;
  for (const player of home) {
    const d = distance(player, ball);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** Move one player toward a steering command, with acceleration, sprint and stamina. */
function movePlayer(player, command, state) {
  const sprinting = command.sprint && player.stamina > 1 && (command.x !== 0 || command.y !== 0);
  const tired = player.stamina < STAMINA.tiredBelow;
  let speed = PLAYER.baseSpeed * (tired ? PLAYER.tiredMultiplier : 1);
  if (sprinting) speed *= PLAYER.sprintMultiplier;
  // A diving goalkeeper stretches further than a run: the dive is the save.
  if (player.role === 'gk' && player.diving > 0) speed *= 2.3;
  if (state.ball.owner === player) speed *= 0.92;
  const length = Math.hypot(command.x, command.y) || 1;
  const wantX = (command.x / length) * speed;
  const wantY = (command.y / length) * speed;
  player.vx += (wantX - player.vx) * Math.min(1, PLAYER.acceleration * STEP / speed);
  player.vy += (wantY - player.vy) * Math.min(1, PLAYER.acceleration * STEP / speed);
  player.x += player.vx * STEP;
  player.y += player.vy * STEP;
  if (Math.hypot(player.vx, player.vy) > 12) {
    player.dirX = player.vx / Math.hypot(player.vx, player.vy);
    player.dirY = player.vy / Math.hypot(player.vx, player.vy);
  }
  clampPlayer(player);
  if (sprinting) player.stamina = Math.max(0, player.stamina - STAMINA.sprintDrainPerSecond * STEP);
  else if (Math.hypot(player.vx, player.vy) < 20) player.stamina = Math.min(STAMINA.max, player.stamina + STAMINA.recoverIdlePerSecond * STEP);
  else player.stamina = Math.min(STAMINA.max, player.stamina + STAMINA.recoverPerSecond * STEP);
}

/** Gently push overlapping players apart so the pack never stacks on one spot. */
function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function spawnConfetti(state, x, y) {
  for (let i = 0; i < 130; i += 1) {
    state.particles.push({
      x: x + state.random.range(-30, 30),
      y: y + state.random.range(-50, 50),
      vx: state.random.range(-160, 160),
      vy: state.random.range(-320, -60),
      color: state.random.pick(PALETTE.confetti),
      life: state.random.range(1.2, 2.4),
      size: state.random.range(3, 7),
    });
  }
}

function stepParticles(state) {
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.vy += 420 * STEP;
    p.x += p.vx * STEP;
    p.y += p.vy * STEP;
    p.life -= STEP;
    if (p.life <= 0 || p.y > PITCH.y1 + 60) state.particles.splice(i, 1);
  }
}

function doPass(state, carrier, toward) {
  const target = choosePassTarget(carrier, state.players, toward);
  if (!target) return false;
  const lead = 0.28;
  // A pass is never perfect: a little error across the line, so a rushed pass can
  // go astray and a defender can step in.
  const dx = target.x - carrier.x;
  const dy = target.y - carrier.y;
  const length = Math.hypot(dx, dy) || 1;
  const error = state.random.range(-18, 18);
  const aim = {
    x: target.x + target.vx * lead + (-dy / length) * error,
    y: target.y + target.vy * lead + (dx / length) * error,
  };
  passBall(state.ball, carrier, aim, BALL.passSpeed, target);
  state.passes[carrier.team === HOME ? 'home' : 'away'] += 1;
  state.events.push('pass');
  return true;
}

function doShoot(state, shooter, towardY) {
  // Even a good striker misses the perfect corner sometimes: a little aim error.
  const aimY = chooseShotAim(shooter, towardY) + state.random.range(-10, 10);
  shootBall(state.ball, shooter, aimY);
  // The keeper's guess for this shot: a fixed error for the whole dive.
  state.ball.diveError = state.random.range(-32, 32);
  state.shots[shooter.team === HOME ? 'home' : 'away'] += 1;
  state.events.push('shoot');
}

function handleOutOfPlay(state, out) {
  const { ball } = state;
  if (out.kind === OUT_GOAL_HOME || out.kind === OUT_GOAL_AWAY) {
    const scoringTeam = out.kind === OUT_GOAL_HOME ? HOME : AWAY;
    state.score[scoringTeam === HOME ? 'home' : 'away'] += 1;
    state.goalTeam = scoringTeam;
    state.goalScorer = ball.lastTouch === scoringTeam
      ? state.players.find((p) => p.team === scoringTeam && p.role === 'fw')
      : null;
    state.phase = PHASE_GOAL;
    state.phaseTimer = GOAL_CELEBRATION_SECONDS;
    state.crowdExcitement = 1;
    const goalX = scoringTeam === HOME ? PITCH.x1 : PITCH.x0;
    spawnConfetti(state, goalX, (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2);
    state.events.push('goal');
    return;
  }
  if (out.kind === OUT_THROW_IN) {
    const receivingTeam = ball.lastTouch === HOME ? AWAY : HOME;
    const x = Math.min(PITCH.x1 - 20, Math.max(PITCH.x0 + 20, out.x));
    const y = out.y <= PITCH.y0 ? PITCH.y0 + 16 : PITCH.y1 - 16;
    state.restart = { kind: 'throw-in', team: receivingTeam, x, y };
  } else if (out.kind === OUT_GOAL_KICK) {
    const defendingTeam = out.side;
    const goalX = defendingTeam === HOME ? PITCH.x0 : PITCH.x1;
    const dir = defendingTeam === HOME ? 1 : -1;
    state.restart = {
      kind: 'goal kick', team: defendingTeam,
      x: goalX + dir * 170, y: (PITCH.y0 + PITCH.y1) / 2,
    };
  }
  // Hand the ball to the nearest player of the receiving team, stood beside the spot.
  const taker = state.players
    .filter((p) => p.team === state.restart.team && p.role !== 'gk')
    .sort((a, b) => distance(a, state.restart) - distance(b, state.restart))[0];
  ball.x = state.restart.x;
  ball.y = state.restart.y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  taker.x = state.restart.x - attackDirection(taker.team) * 24;
  taker.y = state.restart.y;
  ball.owner = taker;
  ball.lastTouch = taker.team;
  ball.receiver = null;
  ball.shot = false;
  dribbleBall(ball, taker);
  state.phase = PHASE_RESTART;
  state.phaseTimer = RESTART_PAUSE_SECONDS;
  state.events.push('whistle');
}

/**
 * Advance the match one fixed step. `human` carries the human's steering, sprint and
 * one-shot pass/shoot flags for this step; pass `null` to let the autopilot drive.
 * Returns the events raised this step (also kept on state.events for the caller).
 */
export function stepMatch(state, human) {
  state.events.length = 0;
  const { ball, players } = state;

  if (state.phase === PHASE_OVER) {
    stepParticles(state);
    return state.events;
  }

  if (state.phase === PHASE_GOAL) {
    state.phaseTimer -= STEP;
    stepParticles(state);
    state.crowdExcitement = Math.max(0.4, state.crowdExcitement - STEP * 0.12);
    if (state.phaseTimer <= 0) placeKickoff(state, state.goalTeam === HOME ? AWAY : HOME);
    return state.events;
  }

  if (state.phase === PHASE_KICKOFF || state.phase === PHASE_RESTART) {
    state.phaseTimer -= STEP;
    if (state.phaseTimer <= 0) state.phase = PHASE_PLAY;
    return state.events;
  }

  // PHASE_PLAY
  state.timeLeft -= STEP;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.phase = PHASE_OVER;
    state.events.push('fulltime');
    return state.events;
  }

  // The crowd wakes up when the ball is near a goal.
  const nearGoal = Math.min(Math.abs(ball.x - PITCH.x0), Math.abs(ball.x - PITCH.x1)) < 260;
  const targetExcitement = nearGoal ? 0.75 : 0.3;
  state.crowdExcitement += (targetExcitement - state.crowdExcitement) * STEP * 0.8;
  stepParticles(state);

  // Who the human controls, and what they do with the ball.
  const controlled = pickControlled(state);
  state.controlledId = controlled.id;
  for (const player of players) player.controlled = player === controlled;

  if (human) {
    movePlayer(controlled, { x: human.steer.x, y: human.steer.y, sprint: human.sprint }, state);
    if (ball.owner === controlled) {
      if (human.pass) doPass(state, controlled, human.clickPass);
      else if (human.shoot || human.clickShoot) doShoot(state, controlled, human.clickShoot ? human.clickShoot.y : null);
    }
  }

  // The other nine players run their AI; an AI carrier may pass or shoot on its command.
  for (const player of players) {
    if (player === controlled) continue;
    const command = aiCommand(player, state);
    movePlayer(player, command, state);
    if (ball.owner === player) {
      if (command.pass) doPass(state, player, null);
      else if (command.shoot) doShoot(state, player, null);
    }
  }
  separatePlayers(players);

  // The ball: dribble, roll, traps and tackles.
  stepBall(ball);
  if (!ball.owner) {
    const sorted = [...players].sort((a, b) => distance(a, ball) - distance(b, ball));
    for (const player of sorted.slice(0, 4)) {
      if (tryTrap(ball, player)) {
        state.events.push('trap');
        break;
      }
    }
  } else {
    const carrier = ball.owner;
    for (const player of players) {
      if (tryTackle(ball, carrier, player, state.random)) {
        state.events.push('tackle');
        break;
      }
    }
    // A loose touch: the carrier's own trap can be beaten by a sprinting press.
  }

  // Goalkeeper save: a keeper on top of a low shot kills it — but only at the line.
  // A keeper cannot smother a shot from mid-flight; it must be at the crossing point
  // when the ball arrives there, which is what makes the dive's guess matter.
  if (!ball.owner && ball.shot) {
    for (const player of players) {
      if (player.role !== 'gk') continue;
      const goalX = defendingGoal(player.team).x;
      if (Math.abs(ball.x - goalX) > 70) continue;
      if (distance(player, ball) < PLAYER.radius + BALL.radius + 8 && ball.z < 30) {
        // Parry it firmly away from the goal, not back into the six-yard box: a weak
        // clearance comes straight back as another shot.
        const clearDir = player.team === HOME ? 1 : -1;
        ball.vx = -ball.vx * 0.4 + clearDir * 430;
        ball.vy = (state.random.next() - 0.5) * 520;
        ball.vz = 230;
        ball.shot = false;
        ball.lastTouch = player.team;
        state.events.push('save');
        break;
      }
    }
  }

  const out = checkOutOfPlay(ball);
  if (out.kind !== 0) handleOutOfPlay(state, out);
  return state.events;
}

/** The clock as "MM:SS" for the scoreboard. */
export function clockText(state) {
  const total = Math.max(0, Math.ceil(state.timeLeft));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function isPlaying(state) {
  return state.phase === PHASE_PLAY;
}
