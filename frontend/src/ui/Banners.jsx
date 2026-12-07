import { useI18n } from '../i18n.jsx';

const EVENT_ICON = { trend: '🔥', sale: '🏷️', rain: '🌧️', tourists: '🚌', payday: '💰' };

export default function Banners({ game, placing, onCancelPlacing }) {
  const { t } = useI18n();
  const arrived = game.arrivedPackages().length;
  const event = game.s.event;
  const litter = game.s.litter.length;
  return (
    <div className="banners">
      {event && (
        <div className="banner event">
          {EVENT_ICON[event.key]} {t(`event.${event.key}`, { color: event.color ? t(`bear.${event.color}`) : '' })}
        </div>
      )}
      {game.paused && <div className="banner paused">⏸ {t('hud.paused')}</div>}
      {placing && (
        <div className="banner placing">
          🔨 {t('banner.placing', { item: t(`furniture.${placing.type}`) })}
          <button className="btn small" onClick={onCancelPlacing}>{t('banner.cancel')}</button>
        </div>
      )}
      {game.customerWaiting() && !game.hasCashier() && (
        <div className="banner alert">❗ {t('banner.waiting')}</div>
      )}
      {litter >= 4 && !game.s.employees.some((e) => e.role === 'cleaner') && (
        <div className="banner">🧹 {t('banner.litter', { n: litter })}</div>
      )}
      {arrived > 0 && (
        <div className="banner">
          📦 {t('banner.packages', { n: arrived })}
          <button className="btn small" onClick={() => game.unpackAll()}>{t('banner.unpackAll')}</button>
        </div>
      )}
    </div>
  );
}
