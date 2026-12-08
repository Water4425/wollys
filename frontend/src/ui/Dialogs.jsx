import { useEffect } from 'react';
import { COSTS, HIMARS, PLOT, RIVALS } from '../game/catalog.js';
import { useI18n } from '../i18n.jsx';
import { clock } from './format.js';
import Modal from './Modal.jsx';

/** One rival store: what it is doing, and the launch button. */
function RivalRow({ game, r }) {
  const { t, money } = useI18n();
  const flying = game.rt.missiles.some((m) => m.rivalId === r.id);
  const share = Math.round(Math.min(RIVALS.maxShare, RIVALS.share + RIVALS.sharePerPlot * (r.plots.length - 2)) * 100);
  return (
    <div className="rival-row">
      <div>
        <strong style={{ color: r.color }}>🏪 {r.name}</strong>
        <div className="muted small-text">
          {r.status === 'raided'
            ? t('rival.raided', { day: Math.floor(r.raidEnds / 1440) + 1, time: clock(r.raidEnds % 1440) })
            : r.status === 'open'
              ? t('rival.open', { share })
              : t('rival.building', { pct: Math.floor((r.progress / (RIVALS.buildHours * 60)) * 100) })}
          {' · '}{t('rival.plots', { n: r.plots.length })}
        </div>
      </div>
      {game.s.launcher && (
        <button className="btn danger small" disabled={flying || game.s.cash < HIMARS.launchCost || !game.isOpen}
          onClick={() => game.launchMissile(r.id)}>
          {flying ? `🚀 ${t('rival.inFlight')}` : `🚀 ${t('rival.launch', { price: money(HIMARS.launchCost) })}`}
        </button>
      )}
    </div>
  );
}

/** The rival stores, the launcher and the launch buttons (rivalId: show that one first). */
export function RivalsPanel({ game, rivalId = null }) {
  const { t, money } = useI18n();
  const rivals = [...game.s.rivals].sort((a, b) => (a.id === rivalId ? -1 : b.id === rivalId ? 1 : 0));
  return (
    <>
      {rivals.length === 0 && <p className="muted">{t('rival.none')}</p>}
      {rivals.map((r) => <RivalRow key={r.id} game={game} r={r} />)}
      {game.s.launcher ? (
        <p className="muted small-text">{t('rival.warn', { rep: HIMARS.reputation })}</p>
      ) : (
        <div className="rival-launcher">
          <p className="muted">{t('rival.noLauncher', { price: money(HIMARS.launcherPrice), launch: money(HIMARS.launchCost) })}</p>
          <button className="btn" disabled={game.s.cash < HIMARS.launcherPrice || !game.isOpen} onClick={() => game.buyLauncher()}>
            🚀 {t('rival.buyLauncher', { price: money(HIMARS.launcherPrice) })}
          </button>
        </div>
      )}
    </>
  );
}

export function RivalDialog({ game, rivalId, onClose }) {
  const { t } = useI18n();
  return (
    <Modal title={`🚀 ${t('rival.title')}`} onClose={onClose} className="rivals"
      footer={<button className="btn wide" onClick={onClose}>{t('land.cancel')}</button>}>
      <RivalsPanel game={game} rivalId={rivalId} />
    </Modal>
  );
}

/** Confirm buying a plot of land (with the plots that connect it to the store). */
/** Confirm buying land: one plot (plot = {px, pz}) or an area (plot = {area: [{px, pz}, ...]}). */
export function BuyLand({ game, plot, onClose }) {
  const { t, money } = useI18n();
  const list = plot.area ?? [plot];
  const offer = game.landOfferMany(list);
  useEffect(() => {
    if (!offer) onClose(); // bought or no longer for sale
  }, [offer, onClose]);
  if (!offer) return null;
  const n = offer.plots.length;
  const afford = offer.cost <= game.s.cash;
  const buy = () => {
    if (game.buyLandMany(list)) onClose();
  };
  return (
    <Modal title={`🌱 ${t('land.confirmTitle')}`} onClose={onClose} className="buy-land"
      footer={(
        <div className="row">
          <button className="btn ghost" onClick={onClose}>{t('land.cancel')}</button>
          <button className="btn primary" onClick={buy} disabled={!afford || !game.isOpen} autoFocus>
            {t('land.confirmBuy', { price: money(offer.cost) })}
          </button>
        </div>
      )}>
      <p>{t('land.confirmSize', { plots: n, m2: n * PLOT * PLOT })}</p>
      {!plot.area && n > 1 && <p className="muted">{t('land.connect', { n: n - 1 })}</p>}
      {!plot.area && <p className="muted small-text">💡 {t('land.areaTip')}</p>}
      <p className="muted small-text">{t('land.rentNote', { rent: money(COSTS.rentPerPlot * n) })}</p>
      {!afford && <p className="neg">{t('land.noCash', { cash: money(game.s.cash) })}</p>}
      {!game.isOpen && <p className="neg">{t('toast.closed')}</p>}
    </Modal>
  );
}

function Row({ label, value, strong, className = '' }) {
  return (
    <tr className={className}>
      <td>{label}</td>
      <td className="num">{strong ? <strong>{value}</strong> : value}</td>
    </tr>
  );
}

function Theft({ stats, hasGuard }) {
  const { t, money } = useI18n();
  if (!stats.stolen && !stats.caught) return null;
  return (
    <div className="lost theft">
      <strong>🕵️ {t('summary.theft')}</strong>
      <ul>
        {stats.stolen > 0 && <li>{t('summary.stolen', { n: stats.stolen, value: money(stats.stolenValue) })}</li>}
        {stats.caught > 0 && <li>{t('summary.caught', { n: stats.caught })}</li>}
      </ul>
      {stats.stolen > 0 && !hasGuard && <p className="muted small-text">🛡️ {t('summary.guardTip')}</p>}
    </div>
  );
}

export function DaySummary({ summary, onNext, hasGuard }) {
  const { t, money } = useI18n();
  const st = summary.stats;
  const lost = st.noStock + st.tooExpensive + st.walkedOut;
  const w = summary.week;
  return (
    <Modal title={`🌙 ${t('summary.title', { day: summary.day })}`} className="summary"
      footer={<button className="btn primary wide" onClick={onNext} autoFocus>☀️ {t('summary.next')}</button>}>
      <p className="muted">{t('summary.night')}</p>
      <table className="table">
        <tbody>
          <Row label={t('summary.customers')} value={st.customers} />
          <Row label={t('summary.sales')} value={st.sales} />
          <Row label={t('summary.revenue')} value={money(st.revenue)} />
          <Row label={t('summary.cogs')} value={money(-st.cogs)} />
          {st.stolenValue > 0 && <Row label={t('pc.stolen')} value={money(-st.stolenValue)} className="neg" />}
          <Row label={t('summary.gross')} value={money(summary.profit)} strong className={summary.profit < 0 ? 'neg' : 'pos'} />
        </tbody>
      </table>
      {lost > 0 && (
        <div className="lost">
          <strong>{t('summary.lost')}: {lost}</strong>
          <ul>
            {st.noStock > 0 && <li>{t('summary.noStock', { n: st.noStock })}</li>}
            {st.tooExpensive > 0 && <li>{t('summary.tooExpensive', { n: st.tooExpensive })}</li>}
            {st.walkedOut > 0 && <li>{t('summary.walkedOut', { n: st.walkedOut })}</li>}
          </ul>
        </div>
      )}
      <Theft stats={st} hasGuard={hasGuard} />
      {w && (
        <>
          <h3>🧾 {t('summary.weekTitle', { n: w.week })}</h3>
          <table className="table">
            <tbody>
              <Row label={t('pc.revenue')} value={money(w.stats.revenue)} />
              <Row label={t('pc.cogs')} value={money(-w.stats.cogs)} />
              {w.stats.stolenValue > 0 && <Row label={t('pc.stolen')} value={money(-w.stats.stolenValue)} className="neg" />}
              <Row label={t('pc.rent')} value={money(-w.costs.rent)} />
              <Row label={t('pc.electricity')} value={money(-w.costs.electricity)} />
              <Row label={t('pc.wages')} value={money(-w.costs.wages)} />
              {w.costs.interest > 0 && <Row label={t('pc.interest')} value={money(-w.costs.interest)} />}
              <Row label={t('summary.weekProfit')} value={money(w.profit)} strong className={w.profit < 0 ? 'neg' : 'pos'} />
            </tbody>
          </table>
        </>
      )}
    </Modal>
  );
}

export function GameOver({ cash, onRestart }) {
  const { t, money } = useI18n();
  return (
    <Modal title={`💸 ${t('over.title')}`} className="gameover"
      footer={<button className="btn primary wide" onClick={onRestart}>🧸 {t('over.restart')}</button>}>
      <p>{t('over.text', { cash: money(-cash) })}</p>
    </Modal>
  );
}

export function Help({ onClose }) {
  const { t } = useI18n();
  return (
    <Modal title={`🧸 ${t('help.title')}`} onClose={onClose}
      footer={<button className="btn primary wide" onClick={onClose}>{t('help.close')}</button>}>
      <ol className="help-list">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => <li key={n}>{t(`help.${n}`)}</li>)}
      </ol>
      <p className="muted">🖱️ {t('help.controls')}</p>
      <p className="muted">⌨️ {t('help.keys')}</p>
    </Modal>
  );
}
