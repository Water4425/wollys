import { useEffect, useState } from 'react';
import { useI18n } from '../i18n.jsx';

const TOAST_MS = 4000;

/** Pop-up notifications. The engine queues them in game.events; we take them out here. */
export default function Toasts({ game, version }) {
  const { t } = useI18n();
  const [toasts, setToasts] = useState([]);
  useEffect(() => {
    if (!game.events.length) return;
    const fresh = game.events.splice(0);
    setToasts((old) => [...old, ...fresh].slice(-5));
    for (const e of fresh) {
      setTimeout(() => setToasts((old) => old.filter((x) => x.id !== e.id)), TOAST_MS);
    }
  }, [game, version]);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((e) => (
        <div key={e.id} className={`toast ${e.kind}`}>{t(e.key, e.vars)}</div>
      ))}
    </div>
  );
}
