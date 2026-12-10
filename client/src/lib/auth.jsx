import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState } from 'react';
import { api, refreshSession, setAccessToken, whenSignedOut } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => use(AuthContext);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ status: 'loading', user: null });
  const queries = useQueryClient();

  const signIn = useCallback(({ accessToken, user }) => {
    queries.clear();
    setAccessToken(accessToken);
    setSession({ status: 'in', user });
  }, [queries]);

  const clear = useCallback(() => {
    setAccessToken(null);
    queries.clear();
    setSession({ status: 'out', user: null });
  }, [queries]);

  useEffect(() => {
    whenSignedOut(clear);
    refreshSession().then(({ user }) => setSession({ status: 'in', user }), () => setSession({ status: 'out', user: null }));
  }, [clear]);

  const value = useMemo(() => ({
    ...session,
    signIn,
    clear,
    updateUser: (user) => setSession((s) => ({ ...s, user })),
    signOut: async () => {
      await api('/auth/logout', { method: 'POST' }).catch(() => {});
      clear();
    },
  }), [session, signIn, clear]);
  return <AuthContext value={value}>{children}</AuthContext>;
}
