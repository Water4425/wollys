import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useI18n } from './i18n.jsx';
import AuthScreen from './auth/AuthScreen.jsx';

// The 3D game (three.js) is big; load it only after logging in.
const GameScreen = lazy(() => import('./game/GameScreen.jsx'));

function Loading() {
  const { t } = useI18n();
  return <div className="center-screen"><div className="loading">{t('loading')}</div></div>;
}

export default function App() {
  // undefined = still checking the session, null = logged out
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    api.me().then(setUser, () => setUser(null));
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // logged out locally either way
    }
    setUser(null);
  }, []);

  const { t } = useI18n();
  useEffect(() => {
    if (user) document.title = t('app.title');
  }, [user, t]);

  if (user === undefined) return <Loading />;
  if (!user) return <AuthScreen onLoggedIn={setUser} />;
  return (
    <Suspense fallback={<Loading />}>
      <GameScreen key={user.id} user={user} onLogout={logout} />
    </Suspense>
  );
}
