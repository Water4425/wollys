import { useI18n } from '../i18n.jsx';
import { BEAR_COLORS, BEAR_KEYS, FURNITURE_KEYS } from '../game/catalog.js';

export const FURNITURE_ICON = { shelf_small: '🗄️', shelf_large: '📚', table: '🪵', plant: '🪴', checkpoint: '🚨', baskets: '🧺', register: '🧾', selfcheckout: '🛒' };

export function Swatch({ color }) {
  // rabbits get long ears on their swatch
  return <span className={`swatch ${BEAR_COLORS[color].kind === 'rabbit' ? 'rabbit' : ''}`} style={{ background: BEAR_COLORS[color].hex }} />;
}

export default function StockBar({ game, placing, onPlace }) {
  const { t } = useI18n();
  const inv = game.s.inventory;
  const furniture = FURNITURE_KEYS.filter((k) => inv.furniture[k] > 0);
  const bears = BEAR_KEYS.filter((k) => inv.bears[k] > 0);
  return (
    <footer className="stockbar">
      <strong className="stock-title">📦 {t('stock.title')}</strong>
      {!furniture.length && !bears.length && <span className="muted">{t('stock.empty')}</span>}
      {furniture.length > 0 && (
        <div className="stock-group">
          <span className="muted small-text">{t('stock.furniture')}</span>
          {furniture.map((k) => (
            <button key={k} className={`btn small ${placing?.type === k && !placing.moveId ? 'primary' : ''}`}
              onClick={() => onPlace(k)} title={t(`furniture.desc.${k}`)}>
              {FURNITURE_ICON[k]} {t(`furniture.${k}`)} <span className="badge">{inv.furniture[k]}</span>
            </button>
          ))}
        </div>
      )}
      {bears.length > 0 && (
        <div className="stock-group">
          <span className="muted small-text">{t('stock.bears')}</span>
          {bears.map((k) => (
            <span key={k} className="chip" title={t(`bear.${k}`)}>
              <Swatch color={k} /> {inv.bears[k]}
            </span>
          ))}
        </div>
      )}
    </footer>
  );
}
