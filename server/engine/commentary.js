// Instant built-in commentary, so a ball never waits for the AI.
const LINES = {
  0: ['Defended solidly by {bat}.', '{bowl} beats the outside edge!', 'Straight to the fielder, no run.', 'Good length from {bowl}, nothing doing.'],
  1: ['{bat} nudges it away for a single.', 'Pushed into the gap, they jog one.', 'Quick single! {bat} gets home.'],
  2: ['Worked into the deep, they come back for two.', 'Excellent running from {bat}, two more.'],
  3: ['Chased down just inside the rope. Three runs!'],
  4: ['FOUR! {bat} threads it through the covers.', 'FOUR! Pulled away hard, no chance for the fielder.', 'FOUR! Too full from {bowl} and {bat} drives it.'],
  6: ['SIX! {bat} launches it into the crowd!', 'SIX! Clean as you like over long-on.', 'SIX! {bowl} misses the length and pays for it.'],
  caught: ['OUT! {bat} skies it and the catch is taken. {bowl} strikes!', 'OUT! Edged and taken! {bat} has to go.'],
  bowled: ['OUT! Bowled! {bowl} knocks the stumps over.', 'OUT! Through the gate, {bat} is bowled!'],
  lbw: ['OUT! Trapped in front! {bat} is lbw to {bowl}.'],
  wide: ['Wide. {bowl} loses the line.'],
  noball: ['No-ball! {bowl} has overstepped.'],
};

export function describeBall(ball, random = Math.random) {
  const options = LINES[ball.type === 'run' ? ball.runs : ball.type === 'wicket' ? ball.how : ball.type];
  let text = options[Math.floor(random() * options.length)]
    .replaceAll('{bat}', ball.batter).replaceAll('{bowl}', ball.bowler);
  if (ball.matchComplete) text += ` ${ball.result}!`;
  else if (ball.inningsComplete) text += ` Innings over: ${ball.score}.`;
  return text;
}
