import { useEffect, useRef, useState } from 'react';
import { LangToggle, useI18n } from '../i18n.jsx';
import { weekday } from '../game/engine.js';
import { DAYS_PER_WEEK } from '../game/catalog.js';
import { clock } from './format.js';
import { BUILD } from '../version.js';

function AccountMenu({ user, onNewGame, onLogout, onAdmin, onSettings }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) {
        setOpen(false);
        setConfirming(false);
      }
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button className="btn ghost small" onClick={() => setOpen(!open)} aria-expanded={open}>👤 {user.username} ▾</button>
      {open && (
        <div className="card menu-pop">
          <div className="muted small-text">{t('auth.loggedInAs', { name: user.username })}</div>
          <div className="muted small-text">{t('hud.version', { build: BUILD })}</div>
          <hr />
          <button className="btn small wide" onClick={() => { setOpen(false); onSettings(); }}>⚙️ {t('settings.title')}</button>
          {user.admin && (
            <>
              <button className="btn small wide" onClick={() => { setOpen(false); onAdmin(); }}>🛠️ {t('admin.title')}</button>
              <hr />
            </>
          )}
          {confirming ? (
            <div className="menu-section">
              <span>{t('hud.confirmNewGame')}</span>
              <div className="row">
                <button className="btn danger small" onClick={() => { setOpen(false); setConfirming(false); onNewGame(); }}>
                  {t('hud.confirmYes')}
                </button>
                <button className="btn ghost small" onClick={() => setConfirming(false)}>{t('hud.confirmNo')}</button>
              </div>
            </div>
          ) : (
            <button className="btn small wide danger-text" onClick={() => setConfirming(true)}>🔄 {t('hud.newGame')}</button>
          )}
          <button className="btn small wide" onClick={onLogout}>🚪 {t('auth.logout')}</button>
        </div>
      )}
    </div>
  );
}

const SAVE_LABEL = { saved: 'hud.save', saving: 'hud.saving', failed: 'hud.saveFailed' };

export default function TopBar({ game, user, saveState, onHelp, onNewGame, onLogout, onAdmin, onSettings }) {
  const { t, money } = useI18n();
  const s = game.s;
  const week = Math.floor((s.day - 1) / DAYS_PER_WEEK) + 1;
  const rep = Math.round(s.reputation);
  return (
    <header className="topbar">
      <div className="brand">🧸 {t('app.title')}</div>
      <div className={`stat cash ${s.cash < 0 ? 'negative' : ''}`} title={t('hud.cash')}>💶 {money(s.cash)}</div>
      <div className="stat" title={t('hud.closesAt')}>
        📅 {t('hud.day', { day: s.day })} · {t(`weekday.${weekday(s.day)}`)} · {t('hud.week', { week })}
      </div>
      <div className="stat clock" title={t('hud.time')}>🕒 {clock(s.minute)}</div>
      <div className="stat rep" title={`${t('hud.reputation')}: ${rep}/100`}>
        ⭐ <span className="rep-bar"><span style={{ width: `${rep}%` }} /></span> {rep}
      </div>
      <button className="btn small" onClick={() => { game.paused = !game.paused; game.emit(); }}>
        {game.paused ? `▶ ${t('hud.resume')}` : `⏸ ${t('hud.pause')}`}
      </button>
      <div className="spacer" />
      <span className={`save-state ${saveState}`}>{t(SAVE_LABEL[saveState])}</span>
      <LangToggle />
      <button className="btn ghost small" onClick={onHelp}>❓ {t('hud.help')}</button>
      <AccountMenu user={user} onNewGame={onNewGame} onLogout={onLogout} onAdmin={onAdmin} onSettings={onSettings} />
    </header>
  );
}
