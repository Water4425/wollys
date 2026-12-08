import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useI18n } from './i18n.jsx';
import AuthScreen from './auth/AuthScreen.jsx';
import { BUILD, markOutdated, onOutdated } from './version.js';

const VERSION_CHECK_MS = 60 * 1000;

/**
 * True once the server has another version of the game than this page: checked every minute, when
 * the window gets focus again, and whenever the server refuses a save as outdated.
 */
function useOutdated() {
  const [outdated, setOutdated] = useState(null); // null, 'version' or 'reset'
  useEffect(() => {
    const off = onOutdated((reason) => setOutdated((old) => old ?? reason));
    if (BUILD === 'dev') return off; // the dev server reloads by itself
    const check = () => api.version().then((v) => {
      if (v?.build && v.build !== BUILD) markOutdated();
    }, () => {});
    check();
    const id = setInterval(check, VERSION_CHECK_MS);
    window.addEventListener('focus', check);
    return () => {
      off();
      clearInterval(id);
      window.removeEventListener('focus', check);
    };
  }, []);
  return outdated;
}

/** Covers everything: this version may not be played any more. */
function OutdatedScreen({ reason }) {
  const { t } = useI18n();
  const key = reason === 'reset' ? 'update.reset' : 'update';
  return (
    <div className="outdated-screen" role="alertdialog" aria-modal="true">
      <div className="card">
        <h2>🔄 {t(`${key}.title`)}</h2>
        <p>{t(`${key}.text`)}</p>
        <button className="btn primary wide" onClick={() => window.location.reload()}>{t('update.reload')}</button>
      </div>
    </div>
  );
}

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
  const outdated = useOutdated();

  let page;
  if (user === undefined) page = <Loading />;
  else if (!user) page = <AuthScreen onLoggedIn={setUser} />;
  else {
    page = (
      <Suspense fallback={<Loading />}>
        <GameScreen key={user.id} user={user} onLogout={logout} />
      </Suspense>
    );
  }
  return (
    <>
      {page}
      {outdated && <OutdatedScreen reason={outdated} />}
    </>
  );
}
