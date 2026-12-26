import { useState } from 'react';
import { api, MATCH } from '../lib/api.js';

const SUGGESTIONS = ['Who is the top scorer?', 'Who is bowling best?', 'What does the batting team need?'];

export default function AskPanel({ user, askSignIn }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);

  async function ask(q) {
    if (!user) return askSignIn();
    if (!q.trim() || asking) return;
    setAsking(true);
    setError('');
    try {
      const reply = await api(`${MATCH}/ask`, { question: q });
      setHistory((old) => [{ q, ...reply }, ...old].slice(0, 20));
      setQuestion('');
    } catch (err) { setError(err.message); }
    finally { setAsking(false); }
  }

  return (
    <>
      <h3>Ask the match</h3>
      <p className="hint">Answers come from the live scorecard.</p>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
        <input value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about the score, players or chase" aria-label="Your question" />
        <button disabled={asking}>{asking ? 'Asking' : 'Ask'}</button>
      </form>
      <div className="suggestions">{SUGGESTIONS.map((s) => <button key={s} className="plain" disabled={asking} onClick={() => ask(s)}>{s}</button>)}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="answers" aria-live="polite">
        {history.map((h, i) => (
          <li key={history.length - i}><b>{h.q}</b><p>{h.answer}</p><small>{h.source === 'ai' ? 'AI answer' : 'From the scorecard'}</small></li>
        ))}
      </ul>
    </>
  );
}
