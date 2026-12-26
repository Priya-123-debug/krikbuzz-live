import { useCallback, useEffect, useState } from 'react';
import { api, MATCH } from '../lib/api.js';

const RESULT = { pending: 'Waiting', won: 'Correct', lost: 'Missed', void: 'Not bowled' };

export default function PredictPanel({ user, askSignIn, match, settled }) {
  const [bands, setBands] = useState([]);
  const [mine, setMine] = useState([]);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const userId = user?.id;

  const loadMine = useCallback(async () => {
    if (!userId) { setMine([]); return; }
    try { setMine((await api(`${MATCH}/predictions/me`)).predictions); } catch { /* shown on the next refresh */ }
  }, [userId]);

  useEffect(() => { api(`${MATCH}/predictions/options`).then((r) => setBands(r.bands)).catch((e) => setError(e.message)); }, []);
  useEffect(() => { loadMine(); }, [loadMine, settled]);

  if (!match) return null;
  const open = match.openOver;
  const picked = mine.find((p) => p.game_no === open.gameNo && p.innings === open.innings && p.over_no === open.overNo);
  const where = open.gameNo !== match.gameNo ? 'the next match' : open.innings !== match.innings.length ? 'the chase' : 'this innings';

  async function predict(band) {
    if (!user) return askSignIn();
    setError('');
    setSending(true);
    try { await api(`${MATCH}/predictions`, { ...open, band }); await loadMine(); }
    catch (err) { setError(err.message); }
    finally { setSending(false); }
  }

  return (
    <>
      <h3>How many runs in over {open.overNo + 1} of {where}?</h3>
      <p className="hint">Picks lock when the over starts. Rarer results earn more points.</p>
      <div className="bands">
        {bands.map((b) => (
          <button key={b.id} aria-pressed={picked?.band === b.id} disabled={sending || Boolean(picked)} onClick={() => predict(b.id)}>
            <strong>{b.id}</strong><span>{b.points} pts</span>
          </button>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {mine.length > 0 && (
        <>
          <h3>Your picks</h3>
          <ul className="rows">
            {mine.map((p) => (
              <li key={p.id}>
                <span>Match {p.game_no}, innings {p.innings}, over {p.over_no + 1}: <b>{p.band}</b></span>
                <span className={p.status}>{RESULT[p.status]}{p.points > 0 && ` +${p.points}`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
