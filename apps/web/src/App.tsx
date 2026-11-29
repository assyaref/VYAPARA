import { useEffect, useState } from 'react';
import { api, ApiError, tokenStore, type OwnerAccount } from './api';
import { Login } from './Login';
import { Dashboard } from './Dashboard';

type Session = { owner: OwnerAccount; organizationName: string | null };

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(() => tokenStore.get() !== null);

  useEffect(() => {
    if (!tokenStore.get()) return;
    api
      .me()
      .then(setSession)
      .catch(() => tokenStore.set(null))
      .finally(() => setChecking(false));
  }, []);

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      /* token already invalid */
    }
    tokenStore.set(null);
    setSession(null);
  };

  const onAuthError = (err: unknown) => {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      tokenStore.set(null);
      setSession(null);
      return true;
    }
    return false;
  };

  if (checking) {
    return <div className="grid min-h-screen place-items-center text-sm text-vy-muted">Memuat…</div>;
  }
  if (!session) {
    return (
      <Login
        onLoggedIn={(data) => {
          tokenStore.set(data.token);
          setSession({ owner: data.owner, organizationName: data.organizationName });
        }}
      />
    );
  }
  return <Dashboard session={session} onLogout={logout} onAuthError={onAuthError} />;
}
