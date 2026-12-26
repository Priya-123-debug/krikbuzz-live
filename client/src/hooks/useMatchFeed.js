// Keeps one WebSocket open, reconnects by itself, and asks for missed balls after a drop.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { feedReducer, initialFeed } from '../lib/feedReducer.js';

const SILENCE_LIMIT_MS = 10_000; // a ball comes every 2.5s, so 10s of silence means a dead connection

export function useMatchFeed({ onChat }) {
  const [feed, dispatch] = useReducer(feedReducer, initialFeed);
  const [status, setStatus] = useState('connecting'); // connecting | live | offline
  const [paused, setPaused] = useState(false);        // the "test lost network" button
  const socketRef = useRef(null);
  const lastSeqRef = useRef(0);
  const onChatRef = useRef(onChat);

  useEffect(() => { onChatRef.current = onChat; }, [onChat]);
  useEffect(() => { lastSeqRef.current = feed.lastSeq; }, [feed.lastSeq]);

  const join = useCallback(() => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify({ type: 'join', matchId: 'demo', lastSeq: lastSeqRef.current }));
    }
  }, []);

  useEffect(() => {
    if (paused) { setStatus('offline'); return undefined; }
    let stopped = false;
    let attempts = 0;
    let retryTimer;
    let lastMessageAt = Date.now();

    function connect() {
      clearTimeout(retryTimer);
      const wsBase = (import.meta.env.VITE_WS_URL || '').replace(/\/+$/, '');
      const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
      const socketUrl = wsBase
        ? `${wsBase}/ws`
        : apiBase
          ? `${apiBase.replace(/^http/, 'ws')}/ws`
          : `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;
      const socket = new WebSocket(socketUrl);
      socketRef.current = socket;
      lastMessageAt = Date.now();
      socket.onopen = join;
      socket.onmessage = (event) => {
        if (socketRef.current !== socket) return;
        lastMessageAt = Date.now();
        const message = JSON.parse(event.data);
        if (message.type === 'sync') { attempts = 0; setStatus('live'); }
        if (message.type === 'chat') onChatRef.current(message.message);
        else dispatch(message);
      };
      socket.onclose = () => { if (socketRef.current === socket) retry(); };
    }

    function retry() {
      if (stopped) return;
      setStatus('offline');
      // Wait 0.5s, 1s, 2s... up to 10s, plus a random part so that fans do not all return at once.
      const wait = Math.min(500 * 2 ** attempts++, 10_000) * (0.5 + Math.random() / 2);
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, wait);
    }

    function dropAndReconnect() {
      const old = socketRef.current;
      socketRef.current = null;
      old?.close();
      setStatus('offline');
      connect();
    }

    const checkSilence = () => { if (Date.now() - lastMessageAt > SILENCE_LIMIT_MS) dropAndReconnect(); };
    const watchdog = setInterval(checkSilence, 3000);
    window.addEventListener('online', dropAndReconnect);
    document.addEventListener('visibilitychange', checkSilence);
    connect();

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      clearInterval(watchdog);
      window.removeEventListener('online', dropAndReconnect);
      document.removeEventListener('visibilitychange', checkSilence);
      const old = socketRef.current;
      socketRef.current = null;
      old?.close();
    };
  }, [paused, join]);

  // A gap was noticed: ask again, and keep asking until the server fills it.
  useEffect(() => {
    if (!feed.needsSync) return undefined;
    join();
    const timer = setInterval(join, 1000);
    return () => clearInterval(timer);
  }, [feed.needsSync, join]);

  useEffect(() => {
    if (!feed.caughtUp) return undefined;
    const timer = setTimeout(() => dispatch({ type: 'clearCaughtUp' }), 5000);
    return () => clearTimeout(timer);
  }, [feed.caughtUp]);

  return { feed, status, paused, setPaused };
}
