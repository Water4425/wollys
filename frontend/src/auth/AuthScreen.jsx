import { useEffect, useState } from 'react';
import { api, ApiError } from '../api.js';
import { LangToggle, useI18n } from '../i18n.jsx';
import { checkPassword, isPasswordValid } from './passwordPolicy.js';

/** The invite token from a link like https://host/?invite=TOKEN, if any. */
function inviteFromUrl() {
  return new URLSearchParams(window.location.search).get('invite');
}

function dropInviteFromUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete('invite');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}

/**
 * A deliberately bare login form: it does not say what the site is.
 * There is no open sign-up; an invite link from the Administrator shows the registration form instead.
 */
export default function AuthScreen({ onLoggedIn }) {
  const { t } = useI18n();
  const [invite] = useState(inviteFromUrl);
  // null = no invite in the link, 'checking', 'valid', 'invalid'
  const [inviteState, setInviteState] = useState(invite ? 'checking' : null);
  const registering = inviteState === 'valid';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = t(registering ? 'auth.register' : 'auth.login');
  }, [t, registering]);

  useEffect(() => {
    if (!invite) return;
    api.checkInvite(invite).then(
      (r) => setInviteState(r?.valid ? 'valid' : 'invalid'),
      () => setInviteState('invalid'),
    );
  }, [invite]);

  useEffect(() => {
    if (inviteState === 'invalid') dropInviteFromUrl();
  }, [inviteState]);

  const rules = checkPassword(password);
  const mismatch = registering && repeat.length > 0 && repeat !== password;
  const canSubmit = !busy && username.trim() && password
    && (!registering || (isPasswordValid(password) && repeat === password))
    && (!needTotp || /^\d{6}$/.test(totp));

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const user = registering
        ? await api.register(username.trim(), password, invite)
        : await api.login(username.trim(), password, needTotp ? totp : undefined, remember);
      if (invite) dropInviteFromUrl();
      onLoggedIn(user);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'UNKNOWN';
      if (code === 'TOTP_REQUIRED') setNeedTotp(true);
      if (code === 'INVITE_INVALID') {
        setInviteState('invalid');
        setRepeat('');
      }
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

  if (inviteState === 'checking') {
    return <div className="auth-plain"><p className="muted">{t('loading')}</p></div>;
  }

  return (
    <div className="auth-plain">
      <form onSubmit={submit}>
        {inviteState === 'invalid' && !error && <div className="error-box">{t('err.INVITE_INVALID')}</div>}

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

        {!registering && (
          <label className="remember">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            {t('auth.rememberMe')}
          </label>
        )}

        {error && <div className="error-box">{errText(error)}</div>}

        <button className="btn wide" type="submit" disabled={!canSubmit}>
          {registering ? t('auth.submitRegister') : t('auth.submitLogin')}
        </button>
      </form>
      <div className="auth-lang"><LangToggle /></div>
    </div>
  );
}
