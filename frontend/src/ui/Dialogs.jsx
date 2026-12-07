import { useI18n } from '../i18n.jsx';
import Modal from './Modal.jsx';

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
