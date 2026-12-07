import { PRISON, SPACE } from '../game/catalog.js';
import { useI18n } from '../i18n.jsx';
import Modal from './Modal.jsx';

/** The prison: its cells (upgrade, repair, release, send to space), more cells, the launch pad. */
export default function PrisonPanel({ game, onClose }) {
  const { t, money } = useI18n();
  const p = game.s.prison;
  if (!p) return null;
  const cash = game.s.cash;
  const open = game.isOpen;
  const busy = game.rocketBusy();
  const guard = game.freeGuard();
  return (
    <Modal title={`🔒 ${t('prison.title')}`} onClose={onClose} className="computer prison"
      footer={<span className="muted small-text">{t('prison.food', { price: money(PRISON.foodPerDay) })} · 💶 {money(cash)}</span>}>
      <p>{t('prison.summary', { n: game.prisoners(), cells: p.cells.length })}</p>
      <p className="muted small-text">{t('prison.how')}</p>
      <div className="row">
        {p.cells.length < PRISON.maxCells && (
          <button className="btn" disabled={cash < PRISON.cellPrice || !open} onClick={() => game.addCell()}>
            ➕ {t('prison.addCell', { price: money(PRISON.cellPrice), n: p.cells.length, max: PRISON.maxCells })}
          </button>
        )}
        {!game.s.spacePad && (
          <button className="btn" disabled={cash < SPACE.padPrice || !open} onClick={() => game.buySpacePad()}>
            🚀 {t('prison.buyPad', { price: money(SPACE.padPrice) })}
          </button>
        )}
      </div>
      <div className="cell-list">
        {p.cells.map((cell, i) => (
          <div key={i} className={`cell-card ${cell.prisoner ? 'full' : ''} ${!cell.door || !cell.window ? 'broken' : ''}`}>
            <div className="row spread">
              <strong>{t('prison.cell', { n: i + 1 })}</strong>
              <span className="stars" title={t('prison.levelTip')}>{'★'.repeat(cell.level)}{'☆'.repeat(PRISON.maxLevel - cell.level)}</span>
            </div>
            <div className="small-text">
              {cell.prisoner
                ? <>🧑‍🦲 {t('prison.inmate', { name: cell.prisoner.name, day: cell.prisoner.since })}</>
                : <span className="muted">{t('prison.empty')}</span>}
            </div>
            <div className="small-text muted">
              {t('prison.escape', { pct: (PRISON.escapePerHour[cell.level - 1] * 100).toFixed(1) })}
            </div>
            <div className="row wrap">
              {!cell.door && (
                <button className="btn small danger" disabled={cash < PRISON.repairDoor || !open} onClick={() => game.repairCell(i, 'door')}>
                  🚪 {t('prison.repairDoor', { price: money(PRISON.repairDoor) })}
                </button>
              )}
              {!cell.window && (
                <button className="btn small danger" disabled={cash < PRISON.repairWindow || !open} onClick={() => game.repairCell(i, 'window')}>
                  🪟 {t('prison.repairWindow', { price: money(PRISON.repairWindow) })}
                </button>
              )}
              {cell.level < PRISON.maxLevel && (
                <button className="btn small" disabled={cash < PRISON.upgrade[cell.level - 1] || !open} onClick={() => game.upgradeCell(i)}>
                  ⬆️ {t('prison.upgrade', { price: money(PRISON.upgrade[cell.level - 1]) })}
                </button>
              )}
              {cell.prisoner && (
                <>
                  <button className="btn small" onClick={() => game.release(i)}>🔓 {t('prison.release')}</button>
                  {game.s.spacePad && (
                    <button className="btn small danger" disabled={busy || !guard || cash < SPACE.launchCost || !open}
                      onClick={() => game.sendToSpace(i)} title={t('prison.spaceTip')}>
                      🚀 {busy ? t('prison.rocketBusy') : !guard ? t('prison.needGuard') : t('prison.space', { price: money(SPACE.launchCost) })}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
