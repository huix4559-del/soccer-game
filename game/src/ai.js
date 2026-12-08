// The brains of the nine players the human does not control: teammates who spread into
// space, opponents who press the carrier and cover the goal, and goalkeepers who hold their
// line and dive at shots. Each AI player returns a steering direction and a sprint flag;
// match.js applies them the same way it applies the human's input.

import { PITCH, PLAYER } from './config.js';
import { AWAY, HOME, attackDirection, defendingGoal, targetGoal } from './teams.js';

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Steer `player` toward `point`, returning {x, y} in -1..1 and whether to sprint. */
function steerToward(player, point, sprintWhenFar) {
  const dx = point.x - player.x;
  const dy = point.y - player.y;
  const length = Math.hypot(dx, dy);
  if (length < 6) return { x: 0, y: 0, sprint: false };
  return { x: dx / length, y: dy / length, sprint: sprintWhenFar && length > 180 };
}

/** Where a player belongs when its team has the ball: its shape anchor, shifted upfield. */
export function supportSpot(player, ball) {
  const dir = attackDirection(player.team);
  const shift = dir * (ball.x - (PITCH.x0 + PITCH.x1) / 2) * 0.45;
  const spread = player.role === 'df' ? 0.7 : 1;
  const y = player.homeY + (ball.y - (PITCH.y0 + PITCH.y1) / 2) * 0.32 * spread;
  return {
    x: Math.min(PITCH.x1 - 40, Math.max(PITCH.x0 + 40, player.homeX + shift)),
    y: Math.min(PITCH.y1 - 30, Math.max(PITCH.y0 + 30, y)),
  };
}

/** Where a player belongs when its team defends: goalside of the ball, between ball and goal. */
function defensiveSpot(player, ball) {
  const goal = defendingGoal(player.team);
  const between = 0.45;
  const x = ball.x + (goal.x - ball.x) * between;
  const lane = player.role === 'gk' ? 0 : (player.homeY - (PITCH.y0 + PITCH.y1) / 2) * 0.55;
  return {
    x: Math.min(PITCH.x1 - 30, Math.max(PITCH.x0 + 30, x)),
    y: Math.min(PITCH.y1 - 30, Math.max(PITCH.y0 + 30, ball.y * 0.35 + (player.homeY + lane) * 0.65)),
  };
}

/**
 * The goalkeeper: hold the line a step out, track the ball's height on it, and dive at a
 * shot that is heading for the goal. Returns a steering command; `diving` is set on the
 * player so the renderer can stretch it toward the ball.
 */
export function goalkeeperCommand(player, ball, state) {
  const goal = defendingGoal(player.team);
  const lineX = goal.x + (player.team === HOME ? 14 : -14);
  const distToLine = Math.abs(goal.x - ball.x);
  // The keeper only reacts once the shot is close: before that it holds its line.
  const shotIncoming = !ball.owner && ball.shot && Math.sign(ball.vx) === Math.sign(goal.x - ball.x) && distToLine < 280;
  if (shotIncoming) {
    // Dive across the mouth toward where the ball will cross the line — but a keeper
    // guesses, so the dive lands a little off the perfect spot.
    const timeToLine = Math.abs((goal.x - ball.x) / (ball.vx || 1));
    const crossY = ball.y + ball.vy * timeToLine + (ball.diveError ?? 0);
    player.diving = Math.max(player.diving, 0.45);
    return steerToward(player, { x: lineX, y: crossY }, true);
  }
  player.diving = Math.max(0, player.diving - 0.016);
  const holdY = (PITCH.y0 + PITCH.y1) / 2 + (ball.y - (PITCH.y0 + PITCH.y1) / 2) * 0.42;
  const holdX = lineX + (ball.x - goal.x) * 0.04;
  return steerToward(player, { x: holdX, y: holdY }, false);
}

/**
 * One AI player's command for this step. `controlled` is the human's player, skipped by
 * the caller. The carrier's teammates push up; the nearest two defenders press the ball;
 * everyone else holds a goalside shape. A pass receiver runs to meet the ball.
 */
export function aiCommand(player, state) {
  const { ball, players } = state;
  const myTeam = players.filter((p) => p.team === player.team);
  const carrier = ball.owner;
  const myTeamHasBall = carrier && carrier.team === player.team;

  if (player.role === 'gk') return goalkeeperCommand(player, ball, state);

  // The intended receiver of a pass runs to meet it, whatever the phase.
  if (ball.receiver === player) {
    const lead = 0.25;
    return steerToward(player, { x: ball.x + ball.vx * lead, y: ball.y + ball.vy * lead }, true);
  }

  if (myTeamHasBall) {
    if (carrier === player) {
      // The AI carrier dribbles upfield, passes when pressed, shoots when in range.
      const goal = targetGoal(player.team);
      const distToGoal = Math.hypot(goal.x - player.x, goal.centreY - player.y);
      if (distToGoal < 300) return { x: 0, y: 0, sprint: false, pass: false, shoot: true };
      const nearestOpponent = Math.min(
        ...players.filter((p) => p.team !== player.team).map((p) => distance(player, p)),
      );
      if (nearestOpponent < 30) {
        const target = choosePassTarget(player, players, null);
        if (target) return { x: 0, y: 0, sprint: false, pass: true, shoot: false };
      }
      const laneY = goal.centreY + (player.y - goal.centreY) * 0.4;
      // Sprint-dribble when there is space ahead; hold the ball up when pressed.
      return { ...steerToward(player, { x: goal.x - attackDirection(player.team) * 40, y: laneY }, nearestOpponent > 70), pass: false, shoot: false };
    }
    // Teammates of the carrier: spread into space, ahead of the ball when possible.
    return { ...steerToward(player, supportSpot(player, ball), false), pass: false, shoot: false };
  }

  // Defending: the two nearest outfielders press the carrier, the rest hold shape.
  const outfield = myTeam.filter((p) => p.role !== 'gk' && p !== player);
  const pressers = [...myTeam]
    .filter((p) => p.role !== 'gk')
    .sort((a, b) => distance(a, ball) - distance(b, ball))
    .slice(0, 2);
  if (pressers.includes(player)) {
    const pressPoint = carrier
      ? { x: ball.x + (ball.x - player.x) * 0.05, y: ball.y }
      : { x: ball.x, y: ball.y };
    return steerToward(player, pressPoint, true);
  }
  return steerToward(player, defensiveSpot(player, ball), false);
}

/**
 * Pick a teammate to pass to: prefer one ahead of the carrier, in space, and roughly in
 * the direction the carrier faces (or toward `toward`, a clicked point, when given).
 * Returns the teammate, or null when no pass is on.
 */
export function choosePassTarget(carrier, players, toward) {
  const mates = players.filter((p) => p.team === carrier.team && p !== carrier && p.role !== 'gk');
  if (mates.length === 0) return null;
  const dir = attackDirection(carrier.team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30 || dist > 620) continue;
    // Space: how far the nearest opponent is from this teammate.
    let nearestOpponent = Infinity;
    for (const other of players) {
      if (other.team === carrier.team) continue;
      nearestOpponent = Math.min(nearestOpponent, distance(mate, other));
    }
    let score = nearestOpponent * 0.9 - dist * 0.12 + (dx * dir > 0 ? 55 : 0);
    if (toward) {
      const toTarget = Math.hypot(mate.x - toward.x, mate.y - toward.y);
      score += Math.max(0, 260 - toTarget) * 0.8;
    } else {
      // Without a click, favour the direction the carrier is facing.
      score += (dx * carrier.dirX + dy * carrier.dirY) * 0.25;
    }
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** The best point in the goal mouth to aim a shot at, given the shooter's position. */
export function chooseShotAim(shooter, towardY) {
  const goal = targetGoal(shooter.team);
  const farPost = shooter.y < (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2 ? goal.bottom : goal.top;
  const nearPost = farPost === goal.top ? goal.bottom : goal.top;
  if (towardY !== undefined && towardY !== null) {
    return Math.min(goal.bottom - 12, Math.max(goal.top + 12, towardY));
  }
  // Aim for the far corner, inside the post by a boot's width.
  return farPost + (nearPost - farPost) * 0.12;
}

/**
 * The screenshot autopilot: the human's stand-in. It chases the ball when defending,
 * dribbles upfield with it, passes when pressed, and shoots when it is in range.
 * Returns {steer, sprint, pass, shoot} for the controlled player.
 */
export function autopilotCommand(controlled, state) {
  const { ball, players } = state;
  const carrier = ball.owner;
  const goal = targetGoal(HOME);
  if (carrier === controlled) {
    const distToGoal = Math.hypot(goal.x - controlled.x, goal.centreY - controlled.y);
    const nearestOpponent = Math.min(
      ...players.filter((p) => p.team === AWAY).map((p) => distance(controlled, p)),
    );
    if (distToGoal < 300) return { steer: { x: 0, y: 0 }, sprint: false, pass: false, shoot: true };
    if (nearestOpponent < 40) {
      const target = choosePassTarget(controlled, players, null);
      if (target) return { steer: { x: 0, y: 0 }, sprint: false, pass: true, shoot: false };
    }
    return { steer: steerToward(controlled, { x: goal.x - 60, y: goal.centreY }, true), sprint: true, pass: false, shoot: false };
  }
  if (carrier && carrier.team === HOME) {
    return { steer: steerToward(controlled, supportSpot(controlled, ball), false), sprint: false, pass: false, shoot: false };
  }
  // Defending or chasing a loose ball: go to the ball.
  const toBall = steerToward(controlled, { x: ball.x, y: ball.y }, true);
  return { steer: toBall, sprint: true, pass: false, shoot: false };
}
