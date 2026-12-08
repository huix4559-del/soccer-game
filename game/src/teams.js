// The two teams: their names, kits and kickoff shapes. Both are invented clubs — no real
// club or player names anywhere. Home (Greenfield Rovers, green) defends the left goal and
// attacks right; away (Riverside United, red) is the mirror image.

import { PITCH, ROLES, SHIRT_NUMBERS, TEAMS } from './config.js';

export const HOME = 0;
export const AWAY = 1;

/**
 * Kickoff spots for one team, as fractions across the pitch from its own goal line.
 * The striker of the kicking-off team stands just behind the centre spot with the ball.
 */
const SHAPE = {
  gk: { x: 0.035, y: 0.5 },
  df: [
    { x: 0.2, y: 0.24 },
    { x: 0.2, y: 0.76 },
  ],
  mf: { x: 0.42, y: 0.5 },
  fw: { x: 0.6, y: 0.5 },
};

function spotFor(team, role, roleIndex) {
  const spot = role === 'df' ? SHAPE.df[roleIndex] : SHAPE[role];
  const x = PITCH.x0 + spot.x * (PITCH.x1 - PITCH.x0);
  const y = PITCH.y0 + spot.y * (PITCH.y1 - PITCH.y0);
  // The away team mirrors the shape across the centre spot.
  if (team === AWAY) return { x: PITCH.x0 + PITCH.x1 - x, y };
  return { x, y };
}

/** One player: position, velocity, facing, stamina and where its shape says it belongs. */
export function createPlayer(team, index, random) {
  const role = ROLES[index];
  const roleIndex = ROLES.slice(0, index).filter((r) => r === role).length;
  const home = spotFor(team, role, roleIndex);
  return {
    id: team * 10 + index,
    team,
    role,
    number: SHIRT_NUMBERS[index],
    x: home.x,
    y: home.y,
    vx: 0,
    vy: 0,
    dirX: team === HOME ? 1 : -1,
    dirY: 0,
    stamina: 100,
    homeX: home.x,
    homeY: home.y,
    // A little wobble so teammates do not stack on one anchor point.
    wobble: random.range(0, Math.PI * 2),
    controlled: false,
    diving: 0,
  };
}

export function createTeams(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) players.push(createPlayer(team, index, random));
  }
  return players;
}

/** The goal a team attacks: home attacks the right-hand goal, away the left. */
export function attackDirection(team) {
  return team === HOME ? 1 : -1;
}

export function teamOf(player) {
  return TEAMS[player.team];
}

/** The goal mouth a team shoots at, as {x, top, bottom, centreY}. */
export function targetGoal(team) {
  const x = attackDirection(team) === 1 ? PITCH.x1 : PITCH.x0;
  return { x, top: PITCH.goalMouthTop, bottom: PITCH.goalMouthBottom, centreY: (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2 };
}

export function defendingGoal(team) {
  return targetGoal(team === HOME ? AWAY : HOME);
}
