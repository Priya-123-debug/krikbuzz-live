// Rewrites the big moments (wickets and sixes) with the LLM, after the ball has been shown.
const SYSTEM = `You are a lively cricket commentator. Write ONE sentence, under 25 words, about the ball
described in the JSON. Use only facts from the JSON. No hashtags, no emojis, no quotation marks.`;

export function startAiCommentator({ simulator, llm, countViewers }) {
  simulator.on('ball', async ({ ball }) => {
    const bigMoment = ball.type === 'wicket' || ball.runs === 6;
    if (!llm.enabled || !bigMoment || countViewers() === 0) return; // nobody watching: save the quota
    const facts = {
      batter: ball.batter, bowler: ball.bowler, event: ball.type === 'wicket' ? `out, ${ball.how}` : 'six',
      score: ball.score, overs: ball.overs, innings: ball.innings, result: ball.result,
    };
    const text = await llm.complete({ system: SYSTEM, user: JSON.stringify(facts), budgetShare: 0.4 });
    if (text) {
      await simulator.improveCommentary(ball.seq, text.slice(0, 300))
        .catch((err) => console.error('[commentator]', err.message));
    }
  });
}
