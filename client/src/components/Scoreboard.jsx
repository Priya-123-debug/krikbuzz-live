import BallChip from './BallChip.jsx';

const STATUS = { live: 'Live', connecting: 'Connecting', offline: 'Offline' };

export default function Scoreboard({ match, status, viewers, lastBall }) {
  if (!match) return <section className="board loading">Walking out to the middle…</section>;
  const current = match.innings.at(-1);
  const first = match.innings.length === 2 ? match.innings[0] : null;
  const batters = current.batters.filter((b) => b.batting);
  const bowler = current.bowlers.find((b) => b.bowling);
  const over = match.thisOver.length ? match.thisOver : lastBall?.overSummary?.balls ?? [];

  return (
    <section className="board" aria-label="Live score">
      <div className="board-top">
        <span className={`status ${status}`}>{STATUS[status]}</span>
        <span>Match {match.gameNo} · {match.oversPerInnings} overs a side</span>
        {viewers > 0 && <span>{viewers} watching</span>}
      </div>

      {first && <p className="first-innings">{first.team.name} {first.runs}/{first.wickets} ({first.overs})</p>}
      <div className="score">
        <h2>{current.team.name}</h2>
        <p className="runs">
          <span key={match.seq} className="plate">{current.runs}<i>/</i>{current.wickets}</span>
          <small>{current.overs} ov</small>
        </p>
      </div>

      <p className="situation">
        {match.result
          ?? (match.chase && `Need ${match.chase.runsNeeded} from ${match.chase.ballsLeft} balls`)
          ?? (match.target ? `Innings break. Target ${match.target}` : `Run rate ${match.runRate.toFixed(2)}`)}
      </p>

      {batters.length > 0 && (
        <div className="players">
          {batters.map((b) => <p key={b.name}><span>{b.name}{b.onStrike && <b aria-label="on strike"> *</b>}</span><span>{b.runs} ({b.balls})</span></p>)}
          {bowler && <p className="bowler"><span>{bowler.name}</span><span>{bowler.wickets}/{bowler.runs} ({bowler.overs})</span></p>}
        </div>
      )}
      <div className="over" aria-label="This over">{over.map((s, i) => <BallChip key={i} symbol={s} />)}</div>
    </section>
  );
}
