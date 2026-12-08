// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=kickoff|play|goal|fulltime (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { STEP } from './config.js';
import { createAudio } from './audio.js';
import { createMatch, stepMatch, clockText, PHASE_OVER } from './match.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createMatch(seed);
window.__match = state;
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, scene.best, audio.isMuted());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toLogical(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and goals.
  function announce(message) {
    status.textContent = message;
  }

  function playEvents(events) {
    for (const event of events) {
      if (event === 'pass') audio.pass();
      else if (event === 'shoot') audio.kick(1);
      else if (event === 'save') audio.kick(0.6);
      else if (event === 'tackle') audio.kick(0.4);
      else if (event === 'goal') {
        audio.cheer(2.4);
        audio.jingle();
        announce(`Goal! Greenfield Rovers ${state.score.home}, Riverside United ${state.score.away}. ${clockText(state)} left.`);
      } else if (event === 'whistle') audio.whistle(false);
      else if (event === 'fulltime') {
        audio.whistle(true);
        announce(`Full time. Greenfield Rovers ${state.score.home}, Riverside United ${state.score.away}.`);
      }
    }
  }

  function startMatch() {
    const fresh = createMatch(Math.floor(Math.random() * 4294967296));
    Object.assign(state, fresh);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick off. Greenfield Rovers against Riverside United.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const result = `Greenfield Rovers ${state.score.home} – ${state.score.away} Riverside United`;
    const prevHome = best ? Number((best.match(/Rovers (\d+)/) || [])[1]) : -1;
    if (state.score.home > state.score.away && state.score.home > prevHome) saveBest(result);
    best = readBest();
    announce(`Full time. ${result}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      startMatch();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const steer = input.steer();
    const length = Math.hypot(steer.x, steer.y) || 1;
    const events = stepMatch(state, {
      steer: { x: steer.x / length, y: steer.y / length },
      sprint: input.isSprinting(),
      pass: Boolean(actions & ACTION_PASS),
      shoot: Boolean(actions & ACTION_SHOOT),
      clickPass: input.takeClickPass(),
      clickShoot: input.takeClickShoot(),
    });
    playEvents(events);
    if (state.phase === PHASE_OVER && screen === SCREEN_PLAY) endMatch();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(state, screen, best, audio.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Greenfield Rovers against Riverside United. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
