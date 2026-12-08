import { useEffect, useState } from 'react';
import { useI18n } from '../i18n.jsx';
import { BEAR_COLORS, BEAR_KEYS, FURNITURE, SELL_BACK } from '../game/catalog.js';
import Modal from './Modal.jsx';
import { FURNITURE_ICON, Swatch } from './StockBar.jsx';

/** The main register (it is part of the store, not furniture): who works there. */
export function MainRegisterPanel({ game, onClose }) {
  const { t } = useI18n();
  return (
    <Modal title={`🛒 ${t('scene.register')}`} onClose={onClose} className="shelf">
      <RegisterStaff game={game} f={{ id: 'main' }} />
    </Modal>
  );
}

/** Which cashier works at this register. */
function RegisterStaff({ game, f }) {
  const { t } = useI18n();
  const cashiers = game.s.employees.filter((e) => e.role === 'cashier');
  const here = game.cashierAt(f.id);
  return (
    <section>
      <h3>💁 {t('register.cashier')}</h3>
      <p>{here ? t('register.staffed', { name: here.name }) : t('register.none')}</p>
      {cashiers.length === 0 ? <p className="muted">{t('register.hireFirst')}</p> : (
        <div className="row wrap">
          {cashiers.map((e) => (
            <button key={e.id} className={`btn small ${(e.register ?? 'main') === f.id ? 'primary' : ''}`}
              onClick={() => game.assignCashier(e.id, f.id)}>
              {e.name} {'★'.repeat(game.level(e))}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** The shelf price of a colour. It applies to every shelf (also used in the computer). */
export function PriceRow({ game, color, label = true }) {
  const { t, money } = useI18n();
  const price = game.priceOf(color);
  const [text, setText] = useState(String(price));
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setText(String(price));
  }, [price, editing]);
  const def = BEAR_COLORS[color];
  const commit = () => {
    setEditing(false);
    if (!game.setPrice(color, text.replace(',', '.'))) setText(String(price));
  };
  const margin = price - def.cost;
  const tooHigh = price > def.suggested * 1.3;
  return (
    <tr>
      <td>{label ? <><Swatch color={color} /> {t(`bear.${color}`)}</> : t('shelf.priceLabel')}</td>
      <td>
        <span className="price-input">€
          <input type="number" min="0" step="0.5" value={text}
            onFocus={() => setEditing(true)} onChange={(e) => setText(e.target.value)} onBlur={commit}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
        </span>
      </td>
      <td className="muted small-text">
        <button className="link" onClick={() => game.setPrice(color, def.suggested)}>{t('shelf.suggested', { p: money(def.suggested) })}</button>
      </td>
      <td className={`small-text ${margin < 0 ? 'neg' : tooHigh ? 'warn' : 'pos'}`}>{t('shelf.margin', { m: money(margin) })}</td>
    </tr>
  );
}

export default function ShelfPanel({ game, id, onClose, onMove }) {
  const { t, money } = useI18n();
  const f = game.findFurniture(id);
  const inv = game.s.inventory.bears;
  const inStock = BEAR_KEYS.filter((k) => inv[k] > 0);
  const [pick, setPick] = useState(null);
  const selected = pick && inv[pick] > 0 ? pick : (f?.lastColor && inv[f.lastColor] > 0 ? f.lastColor : inStock[0] ?? null);

  useEffect(() => {
    if (!f) onClose();
  }, [f, onClose]);
  if (!f) return null;

  const def = FURNITURE[f.type];
  const filled = f.slots.filter(Boolean).length;
  const onShelf = [...new Set(f.slots.filter(Boolean))];
  // colours on this shelf first, then the ones in the stockroom (all prices are in the computer too)
  const priceColors = [...onShelf, ...BEAR_KEYS.filter((k) => !onShelf.includes(k) && inv[k] > 0)];

  const footer = (
    <div className="row">
      <button className="btn" onClick={() => onMove(f)}>✋ {t('shelf.move')}</button>
      <button className="btn" onClick={() => { game.pickUp(f.id); onClose(); }}>📦 {t('shelf.storeAway')}</button>
      <button className="btn" onClick={() => { game.sellPlaced(f.id); onClose(); }}>
        🏷️ {t('shelf.sell', { price: money(FURNITURE[f.type].price * SELL_BACK) })}
      </button>
    </div>
  );

  return (
    <Modal title={`${FURNITURE_ICON[f.type]} ${t(`furniture.${f.type}`)}`} onClose={onClose} className="shelf" footer={footer}>
      {def.register && !def.self && <RegisterStaff game={game} f={f} />}
      {def.self && <p>🛡️ {t('furniture.desc.selfcheckout')}</p>}
      {def.slots === 0 ? (!def.register && <p>🪴 {t('shelf.plant')}</p>) : (
        <>
          <section>
            <h3>{t('shelf.addColor')}</h3>
            {inStock.length === 0 ? <p className="muted">{t('shelf.noBears')}</p> : (
              <div className="color-pick">
                {inStock.map((k) => (
                  <button key={k} className={`chip btn ${selected === k ? 'selected' : ''}`} onClick={() => setPick(k)} title={t(`bear.${k}`)}>
                    <Swatch color={k} /> {inv[k]}
                  </button>
                ))}
              </div>
            )}
          </section>
          <section>
            <div className="row spread">
              <h3>{t('shelf.slots', { n: filled, max: f.slots.length })}</h3>
              <div className="row">
                <button className="btn small" disabled={!selected || filled === f.slots.length} onClick={() => game.fillShelf(f.id, selected)}>
                  ➕ {t('shelf.fill')}
                </button>
                <button className="btn small" disabled={!filled} onClick={() => game.clearShelf(f.id)}>↩️ {t('shelf.clear')}</button>
              </div>
            </div>
            <p className="muted small-text">{t('shelf.clickSlot')}</p>
            <div className={`slot-grid slots-${f.type}`}>
              {f.slots.map((c, i) => (
                <button key={i} className={`slot ${c ? 'full' : 'empty'}`}
                  disabled={!c && !selected}
                  title={c ? t(`bear.${c}`) : selected ? t(`bear.${selected}`) : ''}
                  onClick={() => (c ? game.removeBear(f.id, i) : game.addBear(f.id, i, selected))}>
                  {c ? <span className="slot-bear" style={{ background: BEAR_COLORS[c].hex }}>🧸</span> : '+'}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3>{t('shelf.prices')}</h3>
            <p className="muted small-text">{t('shelf.pricesAll')}</p>
            <table className="table prices">
              <tbody>
                {priceColors.map((k) => <PriceRow key={k} game={game} color={k} />)}
              </tbody>
            </table>
          </section>
          <section>
            <label className="field inline">
              <span>{t('shelf.restock')}</span>
              <select value={f.restock ?? ''} onChange={(e) => game.setRestock(f.id, e.target.value || null)}>
                <option value="">{t('shelf.restockNone')}</option>
                {BEAR_KEYS.map((k) => <option key={k} value={k}>{t(`bear.${k}`)}</option>)}
              </select>
            </label>
          </section>
        </>
      )}
    </Modal>
  );
}
