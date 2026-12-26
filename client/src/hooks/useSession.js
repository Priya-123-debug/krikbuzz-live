import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../lib/api.js';

export function useSession() {
  const [user, setUser] = useState(null);

  const signOut = useCallback(() => { setToken(null); setUser(null); }, []);

  const refresh = useCallback(async () => {
    if (!getToken()) return;
    try { setUser((await api('/auth/me')).user); }
    catch (err) { if (err.status === 401) signOut(); }
  }, [signOut]);

  useEffect(() => { refresh(); }, [refresh]);

  /** mode: 'login' | 'register' | 'guest' */
  const signIn = useCallback(async (mode, details = {}) => {
    const session = await api(`/auth/${mode}`, details);
    setToken(session.token);
    setUser(session.user);
  }, []);

  return { user, signIn, signOut, refresh };
}
