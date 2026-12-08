import { Fragment, useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.jsx';
import Modal from './Modal.jsx';

function useDateTime() {
  const { lang } = useI18n();
  const locale = { nl: 'nl-NL', ru: 'ru-RU' }[lang] ?? 'en-GB';
  return useCallback((iso) => (iso ? new Date(iso).toLocaleString(locale, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  }) : '—'), [locale]);
}

function errorKey(e) {
  return `err.${e instanceof ApiError ? e.code : 'UNKNOWN'}`;
}

/** The newest invite link; the token is only known right after creating it. */
function NewInvite({ invite }) {
  const { t } = useI18n();
  const when = useDateTime();
  const url = `${window.location.origin}/?invite=${invite.token}`;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked (e.g. plain http): the field is selected so it can be copied by hand
      document.getElementById('invite-url')?.select();
    }
  };
  return (
    <div className="note invite-box">
      <div className="row">
        <input id="invite-url" className="invite-url" readOnly value={url} onFocus={(e) => e.target.select()} />
        <button className="btn small" onClick={copy}>{copied ? `✔ ${t('admin.copied')}` : `📋 ${t('admin.copy')}`}</button>
      </div>
      <small className="muted">{t('admin.inviteNote', { time: when(invite.expiresAt) })}</small>
    </div>
  );
}

function inviteStatus(i, t) {
  if (i.usedAt) return { cls: 'used', text: t('admin.usedBy', { name: i.usedBy }) };
  if (new Date(i.expiresAt) <= new Date()) return { cls: 'expired', text: t('admin.expired') };
  return { cls: 'active', text: t('admin.active') };
}

function Invites() {
  const { t } = useI18n();
  const when = useDateTime();
  const [invites, setInvites] = useState(null);
  const [created, setCreated] = useState(null);
  const [error, setError] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const load = useCallback(() => api.listInvites().then(setInvites, (e) => setError(errorKey(e))), []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setError(null);
    try {
      setCreated(await api.createInvite());
      load();
    } catch (e) {
      setError(errorKey(e));
    }
  };
  const revoke = async (id) => {
    try {
      await api.revokeInvite(id);
      if (created?.id === id) setCreated(null);
      load();
    } catch (e) {
      setError(errorKey(e));
    }
  };

  const clearHistory = async () => {
    setConfirmClear(false);
    setError(null);
    try {
      await api.clearInviteHistory();
    } catch (e) {
      setError(errorKey(e));
    }
    load();
  };
  const hasHistory = invites?.some((i) => inviteStatus(i, t).cls !== 'active');

  return (
    <section>
      <div className="row spread">
        <h3>🔗 {t('admin.invites')}</h3>
        <button className="btn primary small" onClick={create}>➕ {t('admin.createInvite')}</button>
      </div>
      <p className="muted small-text">{t('admin.invitesHelp')}</p>
      {created && <NewInvite invite={created} />}
      {error && <div className="error-box">{t(error)}</div>}
      {invites && invites.length === 0 && <p className="muted">{t('admin.noInvites')}</p>}
      {invites && invites.length > 0 && (
        <table className="table">
          <thead>
            <tr><th>{t('admin.id')}</th><th>{t('admin.created')}</th><th>{t('admin.expires')}</th><th>{t('admin.status')}</th><th /></tr>
          </thead>
          <tbody>
            {invites.map((i) => {
              const st = inviteStatus(i, t);
              return (
                <tr key={i.id}>
                  <td className="muted">#{i.id}</td>
                  <td>{when(i.createdAt)}</td>
                  <td>{when(i.expiresAt)}</td>
                  <td><span className={`status ${st.cls}`}>{st.text}</span></td>
                  <td className="num">
                    {st.cls === 'active' && <button className="btn ghost small" onClick={() => revoke(i.id)}>{t('admin.revoke')}</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {hasHistory && (confirmClear ? (
        <div className="row end">
          <span className="small-text">{t('admin.confirmClearHistory')}</span>
          <button className="btn danger small" onClick={clearHistory}>{t('admin.clearHistory')}</button>
          <button className="btn ghost small" onClick={() => setConfirmClear(false)}>{t('hud.confirmNo')}</button>
        </div>
      ) : (
        <div className="row end">
          <button className="btn ghost small" onClick={() => setConfirmClear(true)}>🧹 {t('admin.clearHistory')}</button>
        </div>
      ))}
    </section>
  );
}

/** Rename an account or give it a new password: a small form under the user's row. */
function EditUser({ user, what, onDone, onCancel }) {
  const { t } = useI18n();
  const [value, setValue] = useState(what === 'rename' ? user.username : '');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (what === 'rename') await api.renameUser(user.id, value.trim());
      else await api.setUserPassword(user.id, value);
      onDone(t(what === 'rename' ? 'admin.renamed' : 'admin.passwordSet', { name: what === 'rename' ? value.trim() : user.username }));
    } catch (err) {
      setError(errorKey(err));
      setBusy(false);
    }
  };
  return (
    <form className="row end" onSubmit={save}>
      <label className="small-text" htmlFor={`edit-${user.id}`}>
        {t(what === 'rename' ? 'admin.newUsername' : 'admin.newPassword', { name: user.username })}
      </label>
      <input id={`edit-${user.id}`} className="admin-edit" autoFocus value={value} autoComplete="off"
        type={what === 'password' ? 'password' : 'text'} onChange={(e) => setValue(e.target.value)} />
      <button className="btn primary small" type="submit" disabled={busy || !value}>{t('admin.save')}</button>
      <button className="btn ghost small" type="button" onClick={onCancel}>{t('hud.confirmNo')}</button>
      {error && <span className="neg small-text">{t(error)}</span>}
    </form>
  );
}

function Users({ me }) {
  const { t } = useI18n();
  const when = useDateTime();
  const [users, setUsers] = useState(null);
  const [confirm, setConfirm] = useState(null); // {id, what: 'delete' | 'reset'}
  const [edit, setEdit] = useState(null); // {id, what: 'rename' | 'password'}
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => api.listUsers().then(setUsers, (e) => setError(errorKey(e))), []);
  useEffect(() => { load(); }, [load]);

  const run = async (id, what) => {
    setConfirm(null);
    setError(null);
    setNotice(null);
    try {
      if (what === 'reset') await api.resetProgress(id);
      else await api.deleteUser(id);
    } catch (e) {
      setError(errorKey(e));
    }
    load();
  };
  const ask = (u, what) => {
    setNotice(null);
    setError(null);
    setEdit(null);
    setConfirm({ id: u.id, what });
  };
  const startEdit = (u, what) => {
    setNotice(null);
    setError(null);
    setConfirm(null);
    setEdit({ id: u.id, what });
  };

  return (
    <section>
      <h3>👥 {t('admin.users')}</h3>
      {error && <div className="error-box">{t(error)}</div>}
      {notice && <p className="pos small-text">✔ {notice}</p>}
      {users && (
        <table className="table">
          <thead>
            <tr><th>{t('admin.id')}</th><th>{t('auth.username')}</th><th>{t('admin.created')}</th><th>{t('admin.lastSaved')}</th><th /></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <Fragment key={u.id}>
                <tr>
                  <td className="muted">#{u.id}</td>
                  <td>
                    <strong>{u.username}</strong>
                    {u.admin && <span className="badge">{t('admin.adminBadge')}</span>}
                    {u.id === me?.id && <span className="muted small-text"> ({t('admin.you')})</span>}
                  </td>
                  <td>{when(u.createdAt)}</td>
                  <td>{when(u.lastSaved)}</td>
                  <td className="num">
                    {confirm?.id === u.id ? (
                      <span className="row end">
                        <span className="small-text">
                          {t(confirm.what === 'reset' ? 'admin.confirmReset' : 'admin.confirmDelete', { name: u.username })}
                        </span>
                        <button className="btn danger small" onClick={() => run(u.id, confirm.what)}>
                          {t(confirm.what === 'reset' ? 'admin.reset' : 'admin.delete')}
                        </button>
                        <button className="btn ghost small" onClick={() => setConfirm(null)}>{t('hud.confirmNo')}</button>
                      </span>
                    ) : (
                      <span className="row end">
                        <button className="btn ghost small" onClick={() => startEdit(u, 'rename')}>✏️ {t('admin.rename')}</button>
                        <button className="btn ghost small" onClick={() => startEdit(u, 'password')}>🔑 {t('admin.password')}</button>
                        {u.id !== me?.id && (
                          <button className="btn ghost small" onClick={() => ask(u, 'reset')}>↺ {t('admin.reset')}</button>
                        )}
                        {u.id !== me?.id && (
                          <button className="btn ghost small" onClick={() => ask(u, 'delete')}>🗑️ {t('admin.delete')}</button>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
                {edit?.id === u.id && (
                  <tr>
                    <td colSpan={5}>
                      <EditUser user={u} what={edit.what} onCancel={() => setEdit(null)}
                        onDone={(msg) => { setEdit(null); setNotice(msg); load(); }} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default function AdminPanel({ user, onClose }) {
  const { t } = useI18n();
  return (
    <Modal title={`🛠️ ${t('admin.title')}`} onClose={onClose} className="computer admin">
      <Invites />
      <Users me={user} />
    </Modal>
  );
}
