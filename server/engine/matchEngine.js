// The rules of cricket as pure functions: old state + one outcome -> new state + ball record.
// No database, network, clock or randomness here, which is what makes it easy to test.
import { TEAMS } from './teams.js';

export const OVERS = 10;
export const BALLS_PER_INNINGS = OVERS * 6;
const MAX_WICKETS = 10;
const BOWLERS_USED = 5; // the last five players bowl two overs each

export function newGame(matchId, gameNo, seq = 0) {
  // Swap who bats first every game.
  const [first, second] = gameNo % 2 ? ['MUM', 'CHE'] : ['CHE', 'MUM'];
  return {
    matchId, gameNo, seq,
    status: 'live', // live | completed
    result: null,
    target: null,
    innings: [newInnings(first, second)],
  };
}

function newInnings(batting, bowling) {
  return {
    batting, bowling,
    runs: 0, wickets: 0, balls: 0, extras: 0,
    striker: 0, nonStriker: 1, nextBatter: 2,
    batters: {}, bowlers: {}, // playerIndex -> figures
    over: [],                 // symbols of the over in progress, e.g. ['1', '4', 'W']
    overRuns: 0,
    pastOvers: [],            // runs per finished over
    complete: false,
  };
}

const batterFigures = (inn, i) => (inn.batters[i] ??= { runs: 0, balls: 0, fours: 0, sixes: 0, out: null });
const bowlerFigures = (inn, i) => (inn.bowlers[i] ??= { runs: 0, balls: 0, wickets: 0 });
const bowlerIndex = (inn) => 11 - BOWLERS_USED + (Math.floor(inn.balls / 6) % BOWLERS_USED);
const playerName = (team, i) => TEAMS[team].players[i];
export const formatOvers = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

/**
 * outcome: { type: 'run', runs } | { type: 'wicket', how } | { type: 'wide' } | { type: 'noball' }
 */
export function applyBall(previous, outcome) {
  if (previous.status === 'completed') throw new Error('Match is over: start a new game first');
  const state = structuredClone(previous);
  let inn = state.innings.at(-1);

  if (inn.complete) { // the innings break ends when the first ball of the chase is bowled
    inn = newInnings(inn.bowling, inn.batting);
    state.innings.push(inn);
  }

  const legal = outcome.type === 'run' || outcome.type === 'wicket';
  const runs = outcome.type === 'run' ? outcome.runs : legal ? 0 : 1;
  const overNo = Math.floor(inn.balls / 6);
  const label = `${overNo}.${(inn.balls % 6) + 1}`;
  const strikerIndex = inn.striker;
  const bowler = bowlerIndex(inn);
  const bat = batterFigures(inn, strikerIndex);
  batterFigures(inn, inn.nonStriker);
  const bowl = bowlerFigures(inn, bowler);

  // Score
  inn.runs += runs;
  inn.overRuns += runs;
  bowl.runs += runs;
  if (legal) {
    inn.balls += 1; bat.balls += 1; bowl.balls += 1;
    bat.runs += runs;
    if (runs === 4) bat.fours += 1;
    if (runs === 6) bat.sixes += 1;
  } else {
    inn.extras += 1;
  }
  const symbol = { wicket: 'W', wide: 'Wd', noball: 'Nb' }[outcome.type] ?? String(runs);
  inn.over.push(symbol);

  // Wicket, or batters crossing
  if (outcome.type === 'wicket') {
    inn.wickets += 1; bowl.wickets += 1;
    bat.out = `${outcome.how} b ${playerName(inn.bowling, bowler)}`;
    if (inn.wickets < MAX_WICKETS) {
      inn.striker = inn.nextBatter++;
      batterFigures(inn, inn.striker);
    }
  } else if (legal && runs % 2 === 1) {
    swapStrike(inn);
  }

  // Has anything finished?
  const chaseWon = state.target !== null && inn.runs >= state.target;
  const inningsComplete = inn.balls === BALLS_PER_INNINGS || inn.wickets === MAX_WICKETS || chaseWon;
  const overComplete = legal && inn.balls % 6 === 0;
  const overRuns = inn.overRuns;
  const overBalls = [...inn.over];

  if (overComplete || inningsComplete) {
    inn.pastOvers.push(inn.overRuns);
    inn.over = [];
    inn.overRuns = 0;
    swapStrike(inn);
  }
  if (inningsComplete) {
    inn.complete = true;
    if (state.innings.length === 1) state.target = inn.runs + 1;
    else finishMatch(state);
  }

  state.seq += 1;
  const ball = {
    seq: state.seq, gameNo: state.gameNo, innings: state.innings.length, overNo, label,
    team: inn.batting,
    batter: playerName(inn.batting, strikerIndex),
    bowler: playerName(inn.bowling, bowler),
    type: outcome.type, how: outcome.how ?? null, runs, symbol,
    score: `${inn.runs}/${inn.wickets}`, overs: formatOvers(inn.balls),
    overComplete, inningsComplete, matchComplete: state.status === 'completed',
    overSummary: overComplete || inningsComplete ? { overNo, runs: overRuns, balls: overBalls } : null,
    result: state.result,
    text: '', ai: false,
  };
  return { state, ball };
}

function swapStrike(inn) {
  [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
}

function finishMatch(state) {
  const [first, second] = state.innings;
  state.status = 'completed';
  if (second.runs >= state.target) {
    const left = MAX_WICKETS - second.wickets;
    state.result = `${TEAMS[second.batting].name} won by ${left} wicket${left === 1 ? '' : 's'}`;
  } else if (second.runs === first.runs) {
    state.result = 'Match tied';
  } else {
    const margin = first.runs - second.runs;
    state.result = `${TEAMS[first.batting].name} won by ${margin} run${margin === 1 ? '' : 's'}`;
  }
}

/** The next over that has not started yet, which is the only one fans may predict. */
export function openOver(state) {
  if (state.status === 'completed') return { gameNo: state.gameNo + 1, innings: 1, overNo: 0 };
  const inn = state.innings.at(-1);
  const innings = state.innings.length;
  if (!inn.complete) {
    const current = Math.floor(inn.balls / 6);
    const next = inn.over.length === 0 ? current : current + 1;
    if (next < OVERS) return { gameNo: state.gameNo, innings, overNo: next };
  }
  return innings === 1
    ? { gameNo: state.gameNo, innings: 2, overNo: 0 }
    : { gameNo: state.gameNo + 1, innings: 1, overNo: 0 };
}

/** The scorecard in the shape the web client shows. */
export function toView(state) {
  const innings = state.innings.map((inn) => ({
    team: { code: inn.batting, name: TEAMS[inn.batting].name },
    runs: inn.runs, wickets: inn.wickets, overs: formatOvers(inn.balls), extras: inn.extras,
    pastOvers: inn.pastOvers,
    batters: Object.entries(inn.batters).map(([i, f]) => ({
      name: playerName(inn.batting, i), ...f,
      onStrike: !inn.complete && Number(i) === inn.striker,
      batting: !inn.complete && (Number(i) === inn.striker || Number(i) === inn.nonStriker),
    })),
    bowlers: Object.entries(inn.bowlers).map(([i, f]) => ({
      name: playerName(inn.bowling, i), runs: f.runs, wickets: f.wickets, overs: formatOvers(f.balls),
      bowling: !inn.complete && Number(i) === bowlerIndex(inn),
    })),
  }));
  const inn = state.innings.at(-1);
  const chasing = state.innings.length === 2 && state.status === 'live';
  return {
    matchId: state.matchId, gameNo: state.gameNo, seq: state.seq,
    status: state.status, result: state.result, target: state.target,
    oversPerInnings: OVERS,
    teams: [TEAMS.MUM, TEAMS.CHE].map(({ code, name }) => ({ code, name })),
    innings,
    thisOver: inn.over,
    runRate: inn.balls ? Number(((inn.runs / inn.balls) * 6).toFixed(2)) : 0,
    chase: chasing ? { runsNeeded: state.target - inn.runs, ballsLeft: BALLS_PER_INNINGS - inn.balls } : null,
    openOver: openOver(state),
  };
}
