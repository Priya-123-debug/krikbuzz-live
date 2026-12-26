import { useEffect, useRef, useState } from 'react';
import { api, MATCH } from '../lib/api.js';

export default function ChatPanel({ user, askSignIn, messages, onSent }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => { listRef.current?.scrollTo(0, listRef.current.scrollHeight); }, [messages.length]);

  async function send(event) {
    event.preventDefault();
    if (!user) return askSignIn();
    if (!text.trim() || sending) return;
    setSending(true);
    setError('');
    try { onSent((await api(`${MATCH}/chat`, { text })).message); setText(''); }
    catch (err) { setError(err.message); }
    finally { setSending(false); }
  }

  return (
    <>
      <ul className="chat" ref={listRef}>
        {messages.length === 0 && <li className="hint">No messages yet. Start the chat.</li>}
        {messages.map((m) => <li key={m.id} className={m.user_id === user?.id ? 'mine' : ''}><b>{m.name}</b> {m.text}</li>)}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
      <form className="composer" onSubmit={send}>
        <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Message other fans" aria-label="Chat message" />
        <button disabled={sending}>{sending ? 'Sending' : 'Send'}</button>
      </form>
    </>
  );
}
