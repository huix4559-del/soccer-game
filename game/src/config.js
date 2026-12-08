// Every tuning number, colour and pitch measurement in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. The pitch runs left to right: the home team attacks the right-hand goal.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle and its markings, in logical pixels. */
export const PITCH = {
  x0: 96, y0: 96, x1: 1184, y1: 624,
  goalMouthTop: 290, goalMouthBottom: 430, goalDepth: 26,
  boxDepth: 150, boxTop: 210, boxBottom: 510,
  sixYardDepth: 64, sixYardTop: 265, sixYardBottom: 455,
  penaltySpotOffset: 108, centreRadius: 80, cornerRadius: 12,
};

/** A full match lasts three minutes of play; the clock stops for goal celebrations. */
export const MATCH_SECONDS = 180;
/** How long the GOAL! celebration holds play before the next kickoff. */
export const GOAL_CELEBRATION_SECONDS = 3;
/** How long a throw-in or goal kick pauses play before the ball is live again. */
export const RESTART_PAUSE_SECONDS = 1.2;

export const PLAYER = {
  radius: 13,
  baseSpeed: 218,
  sprintMultiplier: 1.34,
  tiredMultiplier: 0.88,
  acceleration: 2400,
  friction: 5.2,
  dribbleOffset: 20,
  controlRadius: 17,
  tackleRadius: 22,
  tackleChancePerSecond: 1.9,
};

export const BALL = {
  radius: 7,
  groundFriction: 1.6,
  rollingFriction: 0.55,
  gravity: 980,
  /** A ball above this height sails over the crossbar: it cannot score. */
  crossbarHeight: 42,
  passSpeed: 560,
  shotSpeed: 1020,
  shotRise: 170,
  maxSpeed: 1150,
};

export const STAMINA = {
  max: 100,
  sprintDrainPerSecond: 24,
  recoverPerSecond: 13,
  recoverIdlePerSecond: 20,
  tiredBelow: 22,
};

export const TEAMS = [
  {
    name: 'Greenfield Rovers',
    short: 'GFR',
    shirt: '#1f9d55', shirtTrim: '#ffffff', shorts: '#f4f6f0', socks: '#1f9d55',
    number: '#ffffff',
  },
  {
    name: 'Riverside United',
    short: 'RIV',
    shirt: '#d64545', shirtTrim: '#ffd166', shorts: '#23272e', socks: '#d64545',
    number: '#ffffff',
  },
];

/** Five-a-side roles, in kickoff order: goalkeeper, two defenders, midfielder, striker. */
export const ROLES = ['gk', 'df', 'df', 'mf', 'fw'];
export const SHIRT_NUMBERS = [1, 4, 5, 8, 9];

export const PALETTE = {
  backdrop: '#0d1a12',
  stand: '#16241c',
  standEdge: '#223527',
  grassA: '#3da35d',
  grassB: '#379654',
  line: 'rgba(255,255,255,0.92)',
  goalFrame: '#f4f6f0',
  goalNet: 'rgba(255,255,255,0.35)',
  ball: '#f8fafc',
  ballMark: '#1e293b',
  shadow: 'rgba(0,0,0,0.28)',
  hudPanel: 'rgba(10,18,13,0.82)',
  hudText: '#f4f6f0',
  hudMuted: '#a7b8a9',
  accent: '#ffd166',
  banner: '#ffd166',
  bannerText: '#1a2b1f',
  panel: 'rgba(10,20,14,0.94)',
  panelEdge: '#2c4a35',
  crowd: ['#c9a86a', '#b07070', '#7a9ab0', '#a8a898', '#c08050', '#8a7ab0', '#7ab08a'],
  confetti: ['#ffd166', '#f2c94c', '#4fc3f7', '#e5534b', '#f4f6f0', '#7ee081'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'greenfield-rovers.best';
