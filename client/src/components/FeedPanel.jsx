import { useState } from 'react';
import BallChip from './BallChip.jsx';

export default function FeedPanel({ balls, match, paused, setPaused }) {
  const [count, setCount] = useState(40);
  const [view, setView] = useState('balls');
  const newestFirst = balls.slice(-count).reverse();

  return (
    <>
      <div className="toolbar">
        <button className="plain" onClick={() => setView(view === 'balls' ? 'card' : 'balls')}>
          {view === 'balls' ? 'Show scorecard' : 'Show ball by ball'}
        </button>
        <button className="plain" aria-pressed={paused} onClick={() => setPaused(!paused)}>
          {paused ? 'Go back online' : 'Test lost network'}
        </button>
      </div>

      {view === 'card' ? <Scorecard match={match} /> : (
        <ol className="feed">
          {newestFirst.map((ball) => (
            <li key={ball.seq}>
              {ball.overSummary && (
                <p className="over-end">
                  <span>End of over {ball.overSummary.overNo + 1}: {ball.overSummary.runs} runs</span><span>{ball.score}</span>
                </p>
              )}
              <div className={`ball ${ball.type === 'wicket' ? 'is-wicket' : ''}`}>
                <span className="label">{ball.label}</span>
                <BallChip symbol={ball.symbol} />
                <div>
                  <p className="who">{ball.bowler} to {ball.batter}{ball.ai && <em>AI</em>}</p>
                  <p>{ball.text}</p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      {view === 'balls' && balls.length > count && <button className="plain more" onClick={() => setCount(count + 60)}>Show older balls</button>}
    </>
  );
}

function Scorecard({ match }) {
  if (!match) return null;
  return [...match.innings].reverse().map((inn) => (
    <section className="card" key={inn.team.code}>
      <h3>{inn.team.name} <span>{inn.runs}/{inn.wickets} ({inn.overs})</span></h3>
      <table>
        <thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th></tr></thead>
        <tbody>{inn.batters.map((b) => (
          <tr key={b.name}><td>{b.name}<small>{b.out ?? 'not out'}</small></td><td>{b.runs}</td><td>{b.balls}</td><td>{b.fours}</td><td>{b.sixes}</td></tr>
        ))}</tbody>
      </table>
      <table>
        <thead><tr><th>Bowler</th><th>O</th><th>R</th><th>W</th></tr></thead>
        <tbody>{inn.bowlers.map((b) => <tr key={b.name}><td>{b.name}</td><td>{b.overs}</td><td>{b.runs}</td><td>{b.wickets}</td></tr>)}</tbody>
      </table>
    </section>
  ));
}
