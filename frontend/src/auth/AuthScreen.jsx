import { useState } from 'react';
import { api, ApiError } from '../api.js';
import { LangToggle, useI18n } from '../i18n.jsx';
import { checkPassword, isPasswordValid } from './passwordPolicy.js';

export default function AuthScreen({ onLoggedIn }) {
  const { t } = useI18n();
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const registering = mode === 'register';
  const rules = checkPassword(password);
  const mismatch = registering && repeat.length > 0 && repeat !== password;
  const canSubmit = !busy && username.trim() && password
    && (!registering || (isPasswordValid(password) && repeat === password))
    && (!needTotp || /^\d{6}$/.test(totp));

  const switchMode = (m) => {
    setMode(m);
    setError(null);
    setNeedTotp(false);
    setTotp('');
    setRepeat('');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const user = registering
        ? await api.register(username.trim(), password)
        : await api.login(username.trim(), password, needTotp ? totp : undefined);
      onLoggedIn(user);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'UNKNOWN';
      if (code === 'TOTP_REQUIRED') setNeedTotp(true);
      setError(code);
    } finally {
      setBusy(false);
    }
  };

  const errText = (code) => {
    const key = `err.${code}`;
    const s = t(key);
    return s === key ? t('err.UNKNOWN') : s;
  };

  return (
    <div className="auth-screen">
      <div className="auth-lang"><LangToggle /></div>
      <form className="card auth-card" onSubmit={submit}>
        <div className="auth-logo">🧸</div>
        <h1>{t('app.title')}</h1>
        <p className="muted">{t('app.tagline')}</p>

        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!registering}
            className={!registering ? 'tab active' : 'tab'} onClick={() => switchMode('login')}>{t('auth.login')}</button>
          <button type="button" role="tab" aria-selected={registering}
            className={registering ? 'tab active' : 'tab'} onClick={() => switchMode('register')}>{t('auth.register')}</button>
        </div>

        <label className="field">
          <span>{t('auth.username')}</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username"
            maxLength={24} autoFocus required />
          {registering && <small className="muted">{t('auth.usernameHint')}</small>}
        </label>

        <label className="field">
          <span>{t('auth.password')}</span>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={registering ? 'new-password' : 'current-password'} required />
        </label>

        {registering && (
          <>
            <ul className="pw-checklist">
              {rules.map((r) => (
                <li key={r.id} className={r.ok ? 'ok' : 'bad'}>{r.ok ? '✔' : '✘'} {t(r.key, r.vars)}</li>
              ))}
            </ul>
            <label className="field">
              <span>{t('auth.passwordRepeat')}</span>
              <input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)}
                autoComplete="new-password" required />
              {mismatch && <small className="error-text">{t('auth.mismatch')}</small>}
            </label>
          </>
        )}

        {needTotp && !registering && (
          <label className="field">
            <span>{t('auth.totp')}</span>
            <input value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric" autoComplete="one-time-code" autoFocus />
          </label>
        )}

        {error && <div className="error-box">{errText(error)}</div>}

        <button className="btn primary wide" type="submit" disabled={!canSubmit}>
          {busy ? t('loading') : registering ? t('auth.submitRegister') : t('auth.submitLogin')}
        </button>
        <p className="muted small-text">
          {registering ? t('auth.haveAccount') : t('auth.noAccount')}{' '}
          <button type="button" className="link" onClick={() => switchMode(registering ? 'login' : 'register')}>
            {registering ? t('auth.login') : t('auth.register')}
          </button>
        </p>
      </form>
    </div>
  );
}
