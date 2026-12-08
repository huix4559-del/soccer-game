// The screenshot scenes behind ?shot=kickoff|play|goal|fulltime. Each one plays the real
// rules forward from a fresh match for a fixed time, steered by the autopilot, so the frame
// is what a short game really looks like and the same seed always gives the same frame.
// The goal scene keeps trying until a goal goes in (a scripted shot, then a placed ball
// the rules themselves call a goal), so the celebration frame is a real one.

import { PITCH, STEP } from './config.js';
import { autopilotCommand } from './ai.js';
import { createMatch, placeKickoff, pickControlled, stepMatch, PHASE_GOAL, PHASE_OVER, PHASE_PLAY } from './match.js';
import { HOME } from './teams.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 16;
const GOAL_HUNT_SECONDS = 150;
const SIMULATION_CAP = 420;

function stepWithAutopilot(state) {
  let controlled = state.players.find((p) => p.id === state.controlledId);
  if (!controlled) {
    controlled = pickControlled(state);
    state.controlledId = controlled.id;
  }
  const command = autopilotCommand(controlled, state);
  stepMatch(state, {
    steer: command.steer, sprint: command.sprint,
    pass: command.pass, shoot: command.shoot,
    clickPass: null, clickShoot: null,
  });
}

function simulateSeconds(state, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepWithAutopilot(state);
}

/** Set up a scripted shot: the home striker alone in the box, in range to shoot. */
function scriptedShot(state, aimY) {
  const striker = state.players.find((p) => p.team === HOME && p.role === 'fw');
  const ball = state.ball;
  striker.x = 980;
  striker.y = aimY;
  striker.vx = 0;
  striker.vy = 0;
  ball.owner = striker;
  ball.x = striker.x + 20;
  ball.y = striker.y;
  ball.z = 0;
  state.phase = PHASE_PLAY;
  state.phaseTimer = 0;
  stepWithAutopilot(state);
}

/**
 * Set `state` to the named scene and return the screen to draw over it and the best
 * result to show. Any other name stages the kickoff scene.
 */
export function stageShot(name, state) {
  if (name === 'play') {
    simulateSeconds(state, PLAY_SECONDS);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'goal') {
    // Hunt for a real goal first: the autopilot plays until one goes in.
    let hunted = 0;
    while (state.phase !== PHASE_GOAL && hunted < GOAL_HUNT_SECONDS) {
      stepWithAutopilot(state);
      hunted += STEP;
    }
    // No goal yet: take scripted shots from the box until one beats the keeper.
    let attempts = 0;
    while (state.phase !== PHASE_GOAL && attempts < 4) {
      scriptedShot(state, 330 + attempts * 22);
      let waited = 0;
      while (state.phase !== PHASE_GOAL && waited < 4) {
        stepWithAutopilot(state);
        waited += STEP;
      }
      attempts += 1;
    }
    // Still nothing: place the ball over the line and let the rules call the goal.
    if (state.phase !== PHASE_GOAL) {
      state.ball.owner = null;
      state.ball.x = PITCH.x1 + PITCH.goalDepth + 2;
      state.ball.y = (PITCH.goalMouthTop + PITCH.goalMouthBottom) / 2;
      state.ball.z = 0;
      state.ball.vx = 40;
      state.ball.vy = 0;
      state.ball.lastTouch = HOME;
      stepMatch(state, null);
    }
    // Hold the celebration half a second in: banner up, confetti in the air.
    for (let i = 0; i < 0.5 / STEP; i += 1) stepMatch(state, null);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'fulltime') {
    // Play a whole match through at full speed and show the whistle.
    let played = 0;
    while (state.phase !== PHASE_OVER && played < SIMULATION_CAP) {
      stepWithAutopilot(state);
      played += STEP;
    }
    return { screen: SCREEN_OVER, best: '' };
  }
  // kickoff (and anything else): the title screen over the kickoff formation.
  placeKickoff(state, HOME);
  return { screen: SCREEN_TITLE, best: '' };
}

export function createShotMatch(seed) {
  return createMatch(seed);
}
