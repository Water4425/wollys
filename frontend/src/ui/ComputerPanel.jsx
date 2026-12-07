import { useState } from 'react';
import { useI18n } from '../i18n.jsx';
import {
  BEAR_BOXES, BEAR_COLORS, BEAR_KEYS, EMPLOYEES, EXPANSION_WIDTH, FURNITURE, FURNITURE_KEYS,
} from '../game/catalog.js';
import Modal from './Modal.jsx';
import { FURNITURE_ICON, Swatch } from './StockBar.jsx';
import { arrivalTime, clock } from './format.js';

const TABS = ['bears', 'furniture', 'staff', 'store', 'finance'];
const TAB_ICON = { bears: '🧸', furniture: '🗄️', staff: '🧑‍💼', store: '🏬', finance: '📊' };

function BearsTab({ game }) {
  const { t, money } = useI18n();
  const cash = game.s.cash;
  return (
    <>
      <p className="note">⭐ {t('pc.originalNote')}</p>
      <div className="shop-list">
        {BEAR_KEYS.map((k) => {
          const c = BEAR_COLORS[k];
          return (
            <div key={k} className={`shop-item ${c.original ? 'original' : ''}`}>
              <div className="shop-info">
                <div className="shop-name"><Swatch color={k} /> {t(`bear.${k}`)}</div>
                <div className="muted small-text">
                  {t('pc.cost', { price: money(c.cost) })} · {t('pc.suggested', { price: money(c.suggested) })}
                  {' · '}{t('pc.inStock', { n: game.s.inventory.bears[k] })}
                </div>
              </div>
              <div className="shop-buy">
                {BEAR_BOXES.map((b) => {
                  const price = game.bearBoxPrice(k, b.qty);
                  return (
                    <button key={b.qty} className="btn small" disabled={price > cash}
                      onClick={() => game.orderBears(k, b.qty)}>
                      {t('pc.box', { qty: b.qty })} · {money(price)}
                      {b.discount > 0 && <span className="badge good">{t('pc.off', { pct: Math.round(b.discount * 100) })}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function FurnitureTab({ game }) {
  const { t, money } = useI18n();
  return (
    <div className="shop-list">
      {FURNITURE_KEYS.map((k) => (
        <div key={k} className="shop-item">
          <div className="shop-info">
            <div className="shop-name">{FURNITURE_ICON[k]} {t(`furniture.${k}`)}</div>
            <div className="muted small-text">
              {t(`furniture.desc.${k}`)} · {t('pc.inStock', { n: game.s.inventory.furniture[k] })}
            </div>
          </div>
          <div className="shop-buy">
            <button className="btn small" disabled={FURNITURE[k].price > game.s.cash} onClick={() => game.orderFurniture(k)}>
              {t('pc.buy')} · {money(FURNITURE[k].price)}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function StaffTab({ game }) {
  const { t, money } = useI18n();
  const staff = game.s.employees;
  return (
    <>
      <div className="shop-list">
        {Object.entries(EMPLOYEES).map(([role, def]) => {
          const n = staff.filter((e) => e.role === role).length;
          const full = n >= def.max;
          return (
            <div key={role} className="shop-item">
              <div className="shop-info">
                <div className="shop-name">{role === 'cashier' ? '💁' : '📦'} {t(`role.${role}`)} <span className="badge">{n}/{def.max}</span></div>
                <div className="muted small-text">
                  {t(`role.desc.${role}`)} · {t('pc.wage', { wage: money(def.wage) })} · {t('pc.hireFee', { fee: money(def.hireFee) })}
                </div>
              </div>
              <div className="shop-buy">
                <button className="btn small" disabled={full || def.hireFee > game.s.cash} onClick={() => game.hire(role)}>
                  {full ? t('pc.maxStaff') : t('pc.hire')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <h3>{t('pc.employees')}</h3>
      {staff.length === 0 ? <p className="muted">{t('pc.staffNone')}</p> : (
        <ul className="plain-list">
          {staff.map((e) => (
            <li key={e.id} className="row spread">
              <span><strong>{e.name}</strong> · {t(`role.${e.role}`)} · <span className="muted">{t('pc.since', { day: e.hiredDay })}</span></span>
              <button className="btn ghost small" onClick={() => game.fire(e.id)}>{t('pc.fire')}</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function StoreTab({ game }) {
  const { t, money } = useI18n();
  const cost = game.nextExpansionCost();
  return (
    <>
      <p>{t('pc.size', { w: game.s.width, d: game.s.depth })}</p>
      <h3>{t('pc.expand')}</h3>
      {cost === null ? <p className="muted">{t('pc.expandMax')}</p> : (
        <>
          <p className="muted">{t('pc.expandDesc')} (+{EXPANSION_WIDTH} m)</p>
          <button className="btn primary" disabled={cost > game.s.cash} onClick={() => game.expand()}>
            🏗️ {t('pc.expandBtn', { cost: money(cost) })}
          </button>
        </>
      )}
    </>
  );
}

function Pending({ game }) {
  const { t } = useI18n();
  const now = game.absMinute;
  const pending = game.s.packages.filter((p) => p.arrivesAt > now);
  if (!pending.length) return <p className="muted">{t('pc.nothingPending')}</p>;
  return (
    <ul className="plain-list">
      {pending.map((p) => {
        const time = arrivalTime(game, p);
        const name = p.item.kind === 'bear'
          ? `${p.item.qty}× ${t(`bear.${p.item.key}`)}`
          : `${FURNITURE_ICON[p.item.key]} ${t(`furniture.${p.item.key}`)}`;
        return (
          <li key={p.id} className="row spread">
            <span>📦 {name}</span>
            <span className="muted">{time ? t('pc.eta', { time }) : t('pc.etaTomorrow')}</span>
          </li>
        );
      })}
    </ul>
  );
}

function FinanceTab({ game }) {
  const { t, money } = useI18n();
  const c = game.weeklyCosts();
  const w = game.s.weekStats;
  const ledgerVars = (e) => ({
    ...e.vars,
    key: e.vars?.key && BEAR_COLORS[e.vars.key] ? t(`bear.${e.vars.key}`) : e.vars?.key,
  });
  return (
    <div className="finance">
      <section>
        <h3>{t('pc.weekly')}</h3>
        <table className="table">
          <tbody>
            <tr><td>{t('pc.rent')}</td><td className="num">{money(c.rent)}</td></tr>
            <tr><td>{t('pc.electricity')}</td><td className="num">{money(c.electricity)}</td></tr>
            <tr><td>{t('pc.wages')}</td><td className="num">{money(c.wages)}</td></tr>
            <tr className="total"><td>{t('pc.total')}</td><td className="num"><strong>{money(c.total)}</strong></td></tr>
          </tbody>
        </table>
      </section>
      <section>
        <h3>{t('pc.thisWeek')}</h3>
        <table className="table">
          <tbody>
            <tr><td>{t('pc.customers')}</td><td className="num">{w.customers}</td></tr>
            <tr><td>{t('pc.sales')}</td><td className="num">{w.sales}</td></tr>
            <tr><td>{t('pc.revenue')}</td><td className="num">{money(w.revenue)}</td></tr>
            <tr><td>{t('pc.cogs')}</td><td className="num">{money(-w.cogs)}</td></tr>
          </tbody>
        </table>
      </section>
      <section>
        <h3>{t('pc.pending')}</h3>
        <Pending game={game} />
      </section>
      <section>
        <h3>{t('pc.history')}</h3>
        {!game.s.reports.length ? <p className="muted">{t('pc.noReports')}</p> : (
          <table className="table">
            <thead>
              <tr><th>{t('pc.week', { n: '' }).trim()}</th><th className="num">{t('pc.revenue')}</th><th className="num">{t('pc.total')}</th><th className="num">{t('pc.profit')}</th></tr>
            </thead>
            <tbody>
              {game.s.reports.map((r) => (
                <tr key={r.week}>
                  <td>{t('pc.week', { n: r.week })}</td>
                  <td className="num">{money(r.stats.revenue)}</td>
                  <td className="num">{money(-r.costs.total)}</td>
                  <td className={`num ${r.profit < 0 ? 'neg' : 'pos'}`}>{money(r.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className="wide-section">
        <h3>{t('pc.ledger')}</h3>
        {!game.s.ledger.length ? <p className="muted">{t('pc.noLedger')}</p> : (
          <table className="table ledger">
            <tbody>
              {game.s.ledger.map((e, i) => (
                <tr key={i}>
                  <td className="muted">{t('hud.day', { day: e.day })} {clock(e.minute)}</td>
                  <td>{t(e.key, ledgerVars(e))}</td>
                  <td className={`num ${e.amount < 0 ? 'neg' : 'pos'}`}>{money(e.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

export default function ComputerPanel({ game, onClose }) {
  const { t, money } = useI18n();
  const [tab, setTab] = useState('bears');
  const Tab = { bears: BearsTab, furniture: FurnitureTab, staff: StaffTab, store: StoreTab, finance: FinanceTab }[tab];
  return (
    <Modal title={`💻 ${t('pc.title')}`} onClose={onClose} className="computer"
      footer={<span className="muted small-text">🚚 {t('pc.deliveryNote')} · 💶 {money(game.s.cash)}</span>}>
      <div className="tabs" role="tablist">
        {TABS.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'tab active' : 'tab'} onClick={() => setTab(k)}>
            {TAB_ICON[k]} {t(`pc.tab.${k}`)}
          </button>
        ))}
      </div>
      <div className="tab-body"><Tab game={game} /></div>
    </Modal>
  );
}
