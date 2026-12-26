import { useEffect, useRef, useState } from 'react';

export default function SignInDialog({ signIn, onClose }) {
  const [mode, setMode] = useState('register');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);

  useEffect(() => { if (!ref.current.open) ref.current.showModal(); }, []);

  async function submit(how, details) {
    setBusy(true);
    setError('');
    try { await signIn(how, details); onClose(); }
    catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="signin-title">
      <h3 id="signin-title">Join the match</h3>
      <p className="hint">You need a name to predict, chat and ask.</p>
      <button className="primary" disabled={busy} onClick={() => submit('guest', {})}>Continue as guest</button>
      <form onSubmit={(e) => { e.preventDefault(); submit(mode, Object.fromEntries(new FormData(e.target))); }}>
        <label>Name<input name="name" autoComplete="username" required maxLength={20} /></label>
        <label>Password<input name="password" type="password" required maxLength={100}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        <button disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="toolbar">
        <button className="plain" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'Create an account' : 'I have an account'}</button>
        <button className="plain" onClick={onClose}>Close</button>
      </div>
    </dialog>
  );
}
