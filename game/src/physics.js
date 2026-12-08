// The ball: how it rolls, flies, is dribbled, passed and shot, and how it leaves play.
// Pure functions over the match state — no drawing, no input — so the screenshot autopilot
// can drive the same rules a human plays with.

import { BALL, PITCH, PLAYER, STEP } from './config.js';
import { AWAY, HOME, targetGoal } from './teams.js';

export const OUT_NONE = 0;
export const OUT_GOAL_HOME = 1;
export const OUT_GOAL_AWAY = 2;
export const OUT_THROW_IN = 3;
export const OUT_GOAL_KICK = 4;

function clampSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
}

/** The ball rides just ahead of its carrier, in the direction the carrier faces. */
export function dribbleBall(ball, carrier) {
  ball.x = carrier.x + carrier.dirX * PLAYER.dribbleOffset;
  ball.y = carrier.y + carrier.dirY * PLAYER.dribbleOffset;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
}

/**
 * Send the ball rolling toward `to` at `speed`, with a lead so a moving receiver meets it.
 * Returns the receiver when one was named, so the AI can run to meet the pass.
 */
export function passBall(ball, from, to, speed, receiver) {
  const dx = to.x - ball.x;
  const dy = to.y - ball.y;
  const distance = Math.hypot(dx, dy) || 1;
  // Start the ball at the passer's boot in the direction of the pass, so the ball
  // never has to travel through the passer (who would trap it straight back).
  ball.x = from.x + (dx / distance) * PLAYER.dribbleOffset;
  ball.y = from.y + (dy / distance) * PLAYER.dribbleOffset;
  ball.owner = null;
  ball.vx = (dx / distance) * speed;
  ball.vy = (dy / distance) * speed;
  ball.vz = 0;
  ball.z = 0;
  ball.lastTouch = from.team;
  ball.receiver = receiver ?? null;
  ball.passedAt = 0;
  return ball.receiver;
}

/** A shot at the goal mouth: fast, rising, aimed at a point inside the posts. */
export function shootBall(ball, shooter, aimY) {
  const goal = targetGoal(shooter.team);
  const dx = goal.x - ball.x;
  const dy = aimY - ball.y;
  const distance = Math.hypot(dx, dy) || 1;
  const power = BALL.shotSpeed;
  // Start the ball at the shooter's boot in the direction of the shot, so it never
  // travels through the shooter (who would trap it straight back).
  ball.x = shooter.x + (dx / distance) * PLAYER.dribbleOffset;
  ball.y = shooter.y + (dy / distance) * PLAYER.dribbleOffset;
  ball.owner = null;
  ball.vx = (dx / distance) * power;
  ball.vy = (dy / distance) * power;
  // The rise: the ball leaves the ground and the shadow stays behind, so a shot reads
  // as rising even from above.
  ball.vz = BALL.shotRise * (0.7 + 0.6 * Math.min(1, distance / 700));
  ball.z = 0;
  ball.lastTouch = shooter.team;
  ball.receiver = null;
  ball.shot = true;
  return ball;
}

/** Loose-ball physics: roll, friction, height under gravity, and the bounce on landing. */
export function stepBall(ball) {
  if (ball.owner) {
    dribbleBall(ball, ball.owner);
    return;
  }
  ball.x += ball.vx * STEP;
  ball.y += ball.vy * STEP;
  ball.z += ball.vz * STEP;
  ball.vz -= BALL.gravity * STEP;
  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -120) ball.vz = -ball.vz * 0.32;
    else ball.vz = 0;
  }
  const drag = Math.exp(-BALL.groundFriction * STEP);
  const roll = Math.exp(-BALL.rollingFriction * STEP);
  ball.vx *= ball.z > 1 ? drag : roll;
  ball.vy *= ball.z > 1 ? drag : roll;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }
  clampSpeed(ball);
  if (ball.passedAt !== undefined) ball.passedAt += STEP;
}

/**
 * A player traps a loose ball that is low and close. The intended receiver traps from
 * further away; anyone else must be almost on top of it. Returns the new owner or null.
 */
export function tryTrap(ball, player) {
  if (ball.owner || ball.z > 14) return null;
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const distance = Math.hypot(dx, dy);
  const reach = ball.receiver === player ? PLAYER.controlRadius + 12 : PLAYER.controlRadius;
  if (distance > reach) return null;
  // A fast ball skips past a player who is not the intended receiver — unless they
  // are right on it, in which case they intercept the pass.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (ball.receiver !== player && speed > 520 && distance > 12) return null;
  ball.owner = player;
  ball.receiver = null;
  ball.shot = false;
  dribbleBall(ball, player);
  return player;
}

/**
 * A defender pressing the carrier can win the ball: the closer and the longer the press,
 * the likelier the steal. Returns the tackler when the ball changes feet.
 */
export function tryTackle(ball, carrier, tackler, random) {
  if (!ball.owner || ball.owner !== carrier || ball.z > 2) return null;
  if (tackler.team === carrier.team) return null;
  const distance = Math.hypot(ball.x - tackler.x, ball.y - tackler.y);
  if (distance > PLAYER.tackleRadius + 4) return null;
  const chance = PLAYER.tackleChancePerSecond * STEP * (1.25 - distance / (PLAYER.tackleRadius + 8));
  if (random.next() > chance) return null;
  ball.owner = tackler;
  ball.receiver = null;
  ball.shot = false;
  dribbleBall(ball, tackler);
  return tackler;
}

/**
 * Where the ball stands against the lines. A goal counts only when the ball crosses the
 * goal line inside the mouth and below the crossbar; anything else over a line is a
 * throw-in (sides) or a goal kick (behind a goal).
 */
export function checkOutOfPlay(ball) {
  const inMouth = ball.y > PITCH.goalMouthTop && ball.y < PITCH.goalMouthBottom;
  if (ball.x <= PITCH.x0 - PITCH.goalDepth - 6) {
    if (inMouth && ball.z < BALL.crossbarHeight) return { kind: OUT_GOAL_AWAY, x: ball.x, y: ball.y };
    // Over the left line, not a goal: the home goalkeeper's goal kick.
    return { kind: OUT_GOAL_KICK, x: ball.x, y: ball.y, side: HOME };
  }
  if (ball.x >= PITCH.x1 + PITCH.goalDepth + 6) {
    if (inMouth && ball.z < BALL.crossbarHeight) return { kind: OUT_GOAL_HOME, x: ball.x, y: ball.y };
    // Over the right line, not a goal: the away goalkeeper's goal kick.
    return { kind: OUT_GOAL_KICK, x: ball.x, y: ball.y, side: AWAY };
  }
  if (ball.y <= PITCH.y0 - 4 || ball.y >= PITCH.y1 + 4) {
    return { kind: OUT_THROW_IN, x: ball.x, y: ball.y };
  }
  return { kind: OUT_NONE, x: ball.x, y: ball.y };
}

/** Keep a player inside the pitch plus a small margin behind its own goal. */
export function clampPlayer(player) {
  const margin = 30;
  player.x = Math.min(PITCH.x1 + margin, Math.max(PITCH.x0 - margin, player.x));
  player.y = Math.min(PITCH.y1 + margin, Math.max(PITCH.y0 - margin, player.y));
}
