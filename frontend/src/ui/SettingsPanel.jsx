import { useI18n } from '../i18n.jsx';
import Modal from './Modal.jsx';
import { setNaturalWalk, useNaturalWalk } from './settings.js';

/** Settings for this player, kept in this browser. */
export default function SettingsPanel({ onClose }) {
  const { t } = useI18n();
  const naturalWalk = useNaturalWalk();
  return (
    <Modal title={`⚙️ ${t('settings.title')}`} onClose={onClose} className="settings">
      <label className="setting">
        <input type="checkbox" checked={naturalWalk} onChange={(e) => setNaturalWalk(e.target.checked)} />
        <span>
          <strong>{t('settings.naturalWalk')}</strong>
          <span className="muted small-text block">{t('settings.naturalWalkHelp')}</span>
        </span>
      </label>
    </Modal>
  );
}
