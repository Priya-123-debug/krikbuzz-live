import { useCallback, useEffect, useState } from 'react';
import AskPanel from './components/AskPanel.jsx';
import ChatPanel from './components/ChatPanel.jsx';
import FeedPanel from './components/FeedPanel.jsx';
import LeaderboardPanel from './components/LeaderboardPanel.jsx';
import PredictPanel from './components/PredictPanel.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import SignInDialog from './components/SignInDialog.jsx';
import { useMatchFeed } from './hooks/useMatchFeed.js';
import { useSession } from './hooks/useSession.js';
import { api, MATCH } from './lib/api.js';

const TABS = [['feed', 'Live'], ['predict', 'Predict'], ['chat', 'Chat'], ['ask', 'Ask'], ['leaders', 'Leaders']];

export default function App() {
  const [tab, setTab] = useState('feed');
  const [messages, setMessages] = useState([]);
  const [signInOpen, setSignInOpen] = useState(false);
  const session = useSession();

  const addMessages = useCallback((incoming) => {
    setMessages((old) => {
      const byId = new Map([...old, ...incoming].map((m) => [m.id, m]));
      return [...byId.values()].sort((a, b) => a.id - b.id).slice(-200);
    });
  }, []);
  const onChat = useCallback((message) => addMessages([message]), [addMessages]);
  const { feed, status, paused, setPaused } = useMatchFeed({ onChat });

  // Load chat on start, and again after each reconnect to pick up missed messages.
  useEffect(() => {
    if (status === 'live') api(`${MATCH}/chat`).then((r) => addMessages(r.messages)).catch(() => {});
  }, [status, addMessages]);

  // When an over ends, points may have changed. The random delay spreads out the requests.
  const lastBall = feed.balls.at(-1);
  const [settled, setSettled] = useState(0);
  const { refresh } = session;
  const overKey = feed.balls.findLast((b) => b.overSummary)?.seq;
  useEffect(() => {
    if (!overKey) return undefined;
    const timer = setTimeout(() => { refresh(); setSettled(overKey); }, Math.random() * 1500);
    return () => clearTimeout(timer);
  }, [overKey, refresh]);

  const askSignIn = () => setSignInOpen(true);
  const shared = { user: session.user, askSignIn };

  return (
    <div className="app">
      <header className="topbar">
        <h1>Krikbuzz <span>Live</span></h1>
        {session.user
          ? <button className="account" onClick={session.signOut} title="Sign out">{session.user.name} · {session.user.points} pts · Sign out</button>
          : <button className="account" onClick={askSignIn}>Sign in</button>}
      </header>

      <Scoreboard match={feed.match} status={status} viewers={feed.viewers} lastBall={lastBall} />

      <div className="notice" role="status">
        {status === 'offline' && <p className="offline">{paused ? 'Offline test is on. The match is carrying on without you.' : 'Connection lost. Reconnecting…'}</p>}
        {feed.caughtUp > 0 && <p className="caughtup">You're back. Caught up on {feed.caughtUp} missed {feed.caughtUp === 1 ? 'ball' : 'balls'}.</p>}
      </div>

      <nav className="tabs" aria-label="Match sections">
        {TABS.map(([id, label]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>

      <main>
        {tab === 'feed' && <FeedPanel balls={feed.balls} match={feed.match} paused={paused} setPaused={setPaused} />}
        {tab === 'predict' && <PredictPanel {...shared} match={feed.match} settled={settled} />}
        {tab === 'chat' && <ChatPanel {...shared} messages={messages} onSent={onChat} />}
        {tab === 'ask' && <AskPanel {...shared} />}
        {tab === 'leaders' && <LeaderboardPanel user={session.user} settled={settled} />}
      </main>

      {signInOpen && <SignInDialog signIn={session.signIn} onClose={() => setSignInOpen(false)} />}
    </div>
  );
}
