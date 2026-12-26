import { useEffect, useState } from 'react';
import { api, MATCH } from '../lib/api.js';

export default function LeaderboardPanel({ user, settled }) {
  const [leaders, setLeaders] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api(`${MATCH}/leaderboard`).then((r) => { setLeaders(r.leaders); setError(''); }).catch((e) => setError(e.message));
  }, [settled]);

  return (
    <>
      <h3>Top predictors</h3>
      {error && <p className="error" role="alert">{error}</p>}
      {leaders?.length === 0 && <p className="hint">No points yet. The first correct prediction takes the lead.</p>}
      <ol className="rows leaders">
        {leaders?.map((l, i) => (
          <li key={l.id} className={l.id === user?.id ? 'me' : ''}><span><i>{i + 1}</i>{l.name}</span><b>{l.points}</b></li>
        ))}
      </ol>
    </>
  );
}
