import { useState } from 'react';
import { useI18n } from '../i18n.jsx';
import {
  BEAR_BOXES, BEAR_COLORS, BEAR_KEYS, EMPLOYEES, FURNITURE, FURNITURE_KEYS, GOALS, LOANS, MARKETING, PARKING, PLOT,
  PLUSH_KINDS, PRISON, SELL_BACK, plushKind,
} from '../game/catalog.js';
import { weekday } from '../game/engine.js';
import { PriceRow } from './ShelfPanel.jsx';
import { RivalsPanel } from './Dialogs.jsx';
import Modal from './Modal.jsx';
import { FURNITURE_ICON, Swatch } from './StockBar.jsx';
import { arrivalTime, clock } from './format.js';

const TABS = ['bears', 'furniture', 'staff', 'marketing', 'orders', 'store', 'sell', 'goals', 'finance'];
const ROLE_ICON = { cashier: '💁', stocker: '📦', guard: '🛡️', cleaner: '🧹' };
const TAB_ICON = {
  bears: '🧸', furniture: '🗄️', staff: '🧑‍💼', marketing: '📣', orders: '📝', store: '🏬', sell: '🏷️', goals: '🏆', finance: '📊',
};
const AD_ICON = { flyers: '📄', newspaper: '📰', radio: '📻' };

function BearsTab({ game }) {
  const { t, money } = useI18n();
  const cash = game.s.cash;
  return (
    <>
      <p className="note">⭐ {t('pc.originalNote')}</p>
      {PLUSH_KINDS.map((kind) => (
      <div key={kind}>
      <h3>{kind === 'rabbit' ? '🐰' : '🧸'} {t(`plush.${kind}`)}</h3>
      <div className="shop-list">
        {BEAR_KEYS.filter((k) => plushKind(k) === kind).map((k) => {
          const c = BEAR_COLORS[k];
          const sale = game.saleDiscount(k);
          return (
            <div key={k} className={`shop-item ${c.original ? 'original' : ''} ${sale ? 'on-sale' : ''}`}>
              <div className="shop-info">
                <div className="shop-name">
                  <Swatch color={k} /> {t(`bear.${k}`)}
                  {sale > 0 && <span className="badge good">🏷️ {t('pc.saleToday', { pct: Math.round(sale * 100) })}</span>}
                </div>
                <div className="muted small-text">
                  {t('pc.cost', { price: money(c.cost) })} · {t('pc.suggested', { price: money(c.suggested) })}
                  {' · '}{t('pc.inStock', { n: game.s.inventory.bears[k] })}
                </div>
              </div>
              <table className="table prices compact"><tbody><PriceRow game={game} color={k} label={false} /></tbody></table>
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
      </div>
      ))}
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
                <div className="shop-name">{ROLE_ICON[role]} {t(`role.${role}`)} <span className="badge">{n}/{def.max}</span></div>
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
          {staff.map((e) => {
            const lv = game.level(e);
            return (
              <li key={e.id} className="row spread staff-row">
                <span>
                  <strong>{e.name}</strong> · {t(`role.${e.role}`)}
                  {' · '}<span className="stars" title={t('pc.skillTip')}>{'★'.repeat(lv)}{'☆'.repeat(5 - lv)}</span>
                  {lv < 5 && <span className="xp"><span style={{ width: `${Math.round(game.levelProgress(e) * 100)}%` }} /></span>}
                  {' · '}<span className="muted">{t('pc.since', { day: e.hiredDay })}</span>
                </span>
                <span className="row">
                  {e.role === 'cashier' && (
                    <select value={e.register ?? 'main'} onChange={(ev) => game.assignCashier(e.id, ev.target.value === 'main' ? 'main' : Number(ev.target.value))}
                      aria-label={t('pc.registerFor', { name: e.name })}>
                      {game.registers().map((r, i) => (
                        <option key={r.id} value={r.id}>{r.id === 'main' ? t('pc.registerMain') : t('pc.registerN', { n: i + 1 })}</option>
                      ))}
                    </select>
                  )}
                  <button className="btn ghost small" onClick={() => game.fire(e.id)}>{t('pc.fire')}</button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Sell stock you do not need for half of what it cost. */
function SellTab({ game }) {
  const { t, money } = useI18n();
  const inv = game.s.inventory;
  const bears = BEAR_KEYS.filter((k) => inv.bears[k] > 0);
  const furniture = FURNITURE_KEYS.filter((k) => inv.furniture[k] > 0);
  return (
    <>
      <p className="muted">{t('sell.note', { pct: Math.round(SELL_BACK * 100) })}</p>
      {bears.length + furniture.length === 0 && <p className="muted">{t('sell.nothing')}</p>}
      <div className="shop-list">
        {bears.map((k) => {
          const each = BEAR_COLORS[k].cost * SELL_BACK;
          return (
            <div key={k} className="shop-item">
              <div className="shop-info">
                <div className="shop-name"><Swatch color={k} /> {t(`bear.${k}`)} <span className="badge">{inv.bears[k]}</span></div>
                <div className="muted small-text">{t('sell.each', { price: money(each) })}</div>
              </div>
              <div className="shop-buy">
                <button className="btn small" onClick={() => game.sellBears(k, 1)}>{t('sell.one', { price: money(each) })}</button>
                <button className="btn small" onClick={() => game.sellBears(k, inv.bears[k])}>
                  {t('sell.all', { price: money(each * inv.bears[k]) })}
                </button>
              </div>
            </div>
          );
        })}
        {furniture.map((k) => (
          <div key={k} className="shop-item">
            <div className="shop-info">
              <div className="shop-name">{FURNITURE_ICON[k]} {t(`furniture.${k}`)} <span className="badge">{inv.furniture[k]}</span></div>
            </div>
            <div className="shop-buy">
              <button className="btn small" onClick={() => game.sellFurniture(k)}>
                {t('sell.one', { price: money(FURNITURE[k].price * SELL_BACK) })}
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className="muted small-text">{t('sell.placed')}</p>
    </>
  );
}

function MarketingTab({ game }) {
  const { t, money } = useI18n();
  const running = game.activeCampaigns();
  return (
    <>
      <p className="muted">{t('mkt.help')}</p>
      <div className="shop-list">
        {Object.entries(MARKETING).map(([type, def]) => {
          const active = running.find((c) => c.type === type);
          return (
            <div key={type} className="shop-item">
              <div className="shop-info">
                <div className="shop-name">{AD_ICON[type]} {t(`mkt.${type}`)}</div>
                <div className="muted small-text">
                  {t('mkt.effect', { pct: Math.round(def.boost * 100), days: def.days })}
                  {active && <> · <strong className="pos">{t('mkt.runningUntil', { day: active.untilDay })}</strong></>}
                </div>
              </div>
              <div className="shop-buy">
                <button className="btn small" disabled={!!active || def.price > game.s.cash} onClick={() => game.startCampaign(type)}>
                  {active ? t('mkt.running') : `${t('pc.buy')} · ${money(def.price)}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {running.length > 0 && <p className="note">📈 {t('mkt.total', { pct: Math.round(game.marketingBoost() * 100) })}</p>}
    </>
  );
}

function OrdersTab({ game }) {
  const { t, money } = useI18n();
  const orders = game.s.specialOrders;
  const dayName = (day) => `${t(`weekday.${weekday(day)}`)} (${t('hud.day', { day })})`;
  if (!orders.length) return <p className="muted">📝 {t('orders.none')}</p>;
  return (
    <>
      <p className="muted">{t('orders.help')}</p>
      <div className="shop-list">
        {orders.map((o) => {
          const have = game.s.inventory.bears[o.color];
          return (
            <div key={o.id} className={`shop-item order ${o.status}`}>
              <div className="shop-info">
                <div className="shop-name"><Swatch color={o.color} /> {t('orders.line', { qty: o.qty, color: t(`bear.${o.color}`) })}</div>
                <div className="muted small-text">
                  {t('orders.reward', { reward: money(o.reward) })} · {t('orders.due', { day: dayName(o.dueDay) })}
                  {o.status === 'offer' && <> · {t('orders.offerUntil', { day: dayName(o.offerUntil) })}</>}
                  {o.status === 'accepted' && <> · {t('pc.inStock', { n: have })}</>}
                </div>
              </div>
              <div className="shop-buy">
                {o.status === 'offer' ? (
                  <>
                    <button className="btn primary small" onClick={() => game.acceptOrder(o.id)}>{t('orders.accept')}</button>
                    <button className="btn ghost small" onClick={() => game.declineOrder(o.id)}>{t('orders.decline')}</button>
                  </>
                ) : (
                  <button className="btn primary small" disabled={have < o.qty} onClick={() => game.deliverOrder(o.id)}>
                    📦 {t('orders.deliver')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function GoalsTab({ game }) {
  const { t, money } = useI18n();
  const done = game.s.goalsDone;
  return (
    <div className="goal-list">
      {GOALS.map((g) => {
        const finished = done.includes(g.id);
        const p = Math.min(g.target, game.goalProgress(g));
        return (
          <div key={g.id} className={`goal ${finished ? 'done' : ''}`}>
            <div className="row spread">
              <span>{finished ? '✅' : '🎯'} {t(`goal.${g.id}`)}</span>
              <span className="badge good">{money(g.reward)}</span>
            </div>
            {!finished && (
              <div className="progress"><span style={{ width: `${(100 * p) / g.target}%` }} /><em>{p} / {g.target}</em></div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const PLOT_ICON = { owned: '🏬', home: '🏠', buyable: '', rival: '🏪' };

/** A map of the lot: click a plot next to the store to buy it. */
function StoreTab({ game, onBuyLand, onPrison }) {
  const { t, money } = useI18n();
  const price = game.landPrice();
  const cells = game.s.land.length * PLOT * PLOT;
  const rows = game.plotsGrid();
  return (
    <>
      <p>{t('land.size', { cells, plots: game.s.land.length })}</p>
      <p className="muted">{t('land.help', { size: `${PLOT} × ${PLOT}` })}</p>
      <div className="land-map" style={{ gridTemplateColumns: `repeat(${rows[0].length}, 1fr)` }}>
        {rows.flat().map((p) => (
          <button key={`${p.px}-${p.pz}`} className={`plot ${p.status}`}
            style={p.status === 'rival' ? { background: game.rivalOfPlot(p.pz * rows[0].length + p.px)?.color } : undefined}
            disabled={p.status !== 'buyable'}
            title={p.status === 'rival' ? game.rivalOfPlot(p.pz * rows[0].length + p.px)?.name : t(`land.${p.status}`)}
            onClick={() => onBuyLand({ px: p.px, pz: p.pz })}>
            {PLOT_ICON[p.status]}
          </button>
        ))}
        <div className="street" style={{ gridColumn: `1 / span ${rows[0].length}` }}>🚗 {t('land.street')}</div>
      </div>
      <p>{t('land.price', { price: money(price) })}</p>
      <p className="muted small-text">{t('land.costs')}</p>
      <h3>🅿️ {t('parking.title')}</h3>
      <p>{t('parking.text', { n: game.s.parking, max: PARKING.max })}</p>
      {game.s.parking < PARKING.max ? (
        <button className="btn" disabled={game.s.cash < PARKING.price || !game.isOpen} onClick={() => game.buyParking()}>
          🚗 {t('parking.buy', { price: money(PARKING.price) })}
        </button>
      ) : <p className="muted">{t('parking.full')}</p>}
      <h3>🔒 {t('prison.title')}</h3>
      {game.s.prison ? (
        <p>{t('prison.summary', { n: game.prisoners(), cells: game.s.prison.cells.length })}{' '}
          <button className="btn small" onClick={onPrison}>{t('prison.open')}</button></p>
      ) : (
        <>
          <p className="muted">{t('prison.pitch')}</p>
          <button className="btn" disabled={game.s.cash < PRISON.buildPrice || !game.isOpen} onClick={() => game.buildPrison()}>
            🔒 {t('prison.build', { price: money(PRISON.buildPrice) })}
          </button>
        </>
      )}
      <h3>🏪 {t('rival.title')}</h3>
      <RivalsPanel game={game} />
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

function Bank({ game }) {
  const { t, money } = useI18n();
  const loan = game.s.loan;
  return (
    <section>
      <h3>🏦 {t('bank.title')}</h3>
      <p className="muted small-text">{t('bank.help', { rate: Math.round(LOANS.weeklyRate * 100), max: money(LOANS.max) })}</p>
      <p>{t('bank.owed')}: <strong className={loan ? 'neg' : ''}>{money(loan)}</strong></p>
      <div className="row">
        {LOANS.amounts.map((a) => (
          <button key={a} className="btn small" disabled={loan + a > LOANS.max} onClick={() => game.borrow(a)}>
            {t('bank.borrow', { amount: money(a) })}
          </button>
        ))}
        {loan > 500 && (
          <button className="btn small" disabled={game.s.cash <= 0} onClick={() => game.repay(500)}>
            {t('bank.repay', { amount: money(500) })}
          </button>
        )}
        {loan > 0 && (
          <button className="btn small" disabled={game.s.cash <= 0} onClick={() => game.repay(loan)}>
            {t('bank.repayAll')}
          </button>
        )}
      </div>
    </section>
  );
}

function FinanceTab({ game }) {
  const { t, money } = useI18n();
  const c = game.weeklyCosts();
  const w = game.s.weekStats;
  const ledgerVars = (e) => ({
    ...e.vars,
    key: e.vars?.key && BEAR_COLORS[e.vars.key] ? t(`bear.${e.vars.key}`) : e.vars?.key,
    type: e.vars?.type ? t(`mkt.${e.vars.type}`) : undefined,
    goal: e.vars?.goal ? t(`goal.${e.vars.goal}`) : undefined,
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
            {c.interest > 0 && <tr><td>{t('pc.interest')}</td><td className="num">{money(c.interest)}</td></tr>}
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
            <tr><td>{t('pc.stolen')}</td><td className={`num ${w.stolen ? 'neg' : ''}`}>{w.stolen} ({money(-w.stolenValue)})</td></tr>
            <tr><td>{t('pc.caught')}</td><td className="num">{w.caught}</td></tr>
          </tbody>
        </table>
      </section>
      <section>
        <h3>{t('pc.pending')}</h3>
        <Pending game={game} />
      </section>
      <Bank game={game} />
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

export default function ComputerPanel({ game, onClose, onBuyLand, onPrison }) {
  const { t, money } = useI18n();
  const [tab, setTab] = useState('bears');
  const Tab = {
    bears: BearsTab, furniture: FurnitureTab, staff: StaffTab, marketing: MarketingTab, orders: OrdersTab,
    store: StoreTab, sell: SellTab, goals: GoalsTab, finance: FinanceTab,
  }[tab];
  const offers = game.s.specialOrders.filter((o) => o.status === 'offer').length;
  return (
    <Modal title={`💻 ${t('pc.title')}`} onClose={onClose} className="computer"
      footer={<span className="muted small-text">🚚 {t('pc.deliveryNote')} · 💶 {money(game.s.cash)}</span>}>
      <div className="tabs" role="tablist">
        {TABS.map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'tab active' : 'tab'} onClick={() => setTab(k)}>
            {TAB_ICON[k]} {t(`pc.tab.${k}`)}
            {k === 'orders' && offers > 0 && <span className="badge">{offers}</span>}
          </button>
        ))}
      </div>
      <div className="tab-body"><Tab game={game} onBuyLand={onBuyLand} onPrison={onPrison} /></div>
    </Modal>
  );
}
