import { useI18n } from '../i18n.jsx';

export default function Banners({ game, placing, onCancelPlacing }) {
  const { t } = useI18n();
  const arrived = game.arrivedPackages().length;
  return (
    <div className="banners">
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
      {arrived > 0 && (
        <div className="banner">
          📦 {t('banner.packages', { n: arrived })}
          <button className="btn small" onClick={() => game.unpackAll()}>{t('banner.unpackAll')}</button>
        </div>
      )}
    </div>
  );
}
