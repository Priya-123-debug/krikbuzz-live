// Picks what happens on the next ball using weighted random chance.
const OUTCOMES = [
  [30, { type: 'run', runs: 0 }],
  [33, { type: 'run', runs: 1 }],
  [8, { type: 'run', runs: 2 }],
  [1, { type: 'run', runs: 3 }],
  [12, { type: 'run', runs: 4 }],
  [6, { type: 'run', runs: 6 }],
  [6, { type: 'wicket' }],
  [3, { type: 'wide' }],
  [1, { type: 'noball' }],
];
const TOTAL = OUTCOMES.reduce((sum, [weight]) => sum + weight, 0);
const DISMISSALS = ['caught', 'caught', 'caught', 'bowled', 'bowled', 'lbw'];

export function randomOutcome(random = Math.random) {
  let roll = random() * TOTAL;
  for (const [weight, outcome] of OUTCOMES) {
    roll -= weight;
    if (roll < 0) {
      return outcome.type === 'wicket'
        ? { ...outcome, how: DISMISSALS[Math.floor(random() * DISMISSALS.length)] }
        : { ...outcome };
    }
  }
  return { type: 'run', runs: 0 };
}
