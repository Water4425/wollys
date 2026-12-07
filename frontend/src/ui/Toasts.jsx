import { useEffect, useState } from 'react';
import { useI18n } from '../i18n.jsx';

const TOAST_MS = 4000;

/** Engine events carry keys (a colour, an ad type, a goal id); show their names instead. */
function translateVars(t, money, vars = {}) {
  const out = { ...vars };
  if (typeof vars.reward === 'number') out.reward = money(vars.reward);
  if (typeof vars.money === 'number') out.money = money(vars.money);
  if (vars.color) out.color = t(`bear.${vars.color}`);
  if (vars.type) out.type = t(`mkt.${vars.type}`);
  if (vars.goal) out.goal = t(`goal.${vars.goal}`);
  return out;
}

/** Pop-up notifications. The engine queues them in game.events; we take them out here. */
export default function Toasts({ game, version }) {
  const { t, money } = useI18n();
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
        <div key={e.id} className={`toast ${e.kind}`}>{t(e.key, translateVars(t, money, e.vars))}</div>
      ))}
    </div>
  );
}
