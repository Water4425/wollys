import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, ApiError } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { Game } from './engine.js';
import Scene from './Scene.jsx';
import TopBar from '../ui/TopBar.jsx';
import StockBar from '../ui/StockBar.jsx';
import Banners from '../ui/Banners.jsx';
import Toasts from '../ui/Toasts.jsx';
import ComputerPanel from '../ui/ComputerPanel.jsx';
import ShelfPanel from '../ui/ShelfPanel.jsx';
import { BuyLand, DaySummary, GameOver, Help, RivalDialog } from '../ui/Dialogs.jsx';
import AdminPanel from '../ui/AdminPanel.jsx';
import PrisonPanel from '../ui/PrisonPanel.jsx';
import { weekday } from './engine.js';

const AUTOSAVE_MS = 15_000;
const HELP_SEEN = 'wolly.helpSeen';

/** Loads the save, then hands a Game to GameView. A new game gets a fresh Game (and a fresh view). */
export default function GameScreen({ user, onLogout }) {
  const { t } = useI18n();
  const [game, setGameState] = useState(null);
  const generation = useRef(0); // a new Game gets a new GameView
  const setGame = (g) => {
    generation.current++;
    setGameState(g);
  };
  const [error, setError] = useState(null);

  useEffect(() => {
    let live = true;
    api.loadGame().then(
      (saved) => live && setGame(new Game(saved)),
      (e) => {
        if (!live) return;
        if (e instanceof ApiError && e.code === 'NOT_LOGGED_IN') onLogout();
        else setError(e instanceof ApiError ? e.code : 'UNKNOWN');
      },
    );
    return () => { live = false; };
  }, [onLogout]);

  const newGame = useCallback(async () => {
    try {
      await api.deleteGame();
    } catch {
      // the fresh game is saved over the old one at the next autosave anyway
    }
    const g = new Game(null);
    g.dirty = true;
    setGame(g);
    // save the fresh start right away, so a reload cannot bring the old store back
    api.saveGame(g.serialize()).then(() => { g.dirty = false; }, () => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) {
    return (
      <div className="center-screen">
        <div className="card error-box">{t(`err.${error}`) === `err.${error}` ? t('err.UNKNOWN') : t(`err.${error}`)}</div>
      </div>
    );
  }
  if (!game) return <div className="center-screen"><div className="loading">🧸 {t('loading')}</div></div>;
  return <GameView key={generation.current} game={game} user={user} onLogout={onLogout} onNewGame={newGame} />;
}

function GameView({ game, user, onLogout, onNewGame }) {
  const { t } = useI18n();
  const version = useSyncExternalStore(game.subscribe, game.getVersion);
  const [saveState, setSaveState] = useState('saved');
  const [panel, setPanel] = useState(null); // null | {kind: 'computer' | 'help' | 'admin'} | {kind: 'shelf', id}
  const [placing, setPlacing] = useState(null); // null | {type, rot, moveId?}
  const [landToBuy, setLandToBuy] = useState(null); // null | {px, pz}: asking to confirm
  const closeLand = useCallback(() => setLandToBuy(null), []);
  const [rivalPanel, setRivalPanel] = useState(null); // null | {id}: a rival store (or the launcher) was clicked
  const openRival = useCallback((id) => setRivalPanel({ id }), []);
  const closeRival = useCallback(() => setRivalPanel(null), []);
  const [prisonOpen, setPrisonOpen] = useState(false);
  const openPrison = useCallback(() => setPrisonOpen(true), []);
  const closePrison = useCallback(() => setPrisonOpen(false), []);
  const saving = useRef(Promise.resolve());

  // ---------- saving ----------

  const save = useCallback(() => {
    saving.current = saving.current.then(async () => {
      if (!game.dirty) return;
      game.dirty = false;
      setSaveState('saving');
      try {
        await api.saveGame(game.serialize());
        setSaveState(game.dirty ? 'saving' : 'saved');
      } catch (e) {
        game.dirty = true;
        setSaveState('failed');
        if (e instanceof ApiError && e.code === 'NOT_LOGGED_IN') onLogout();
      }
    });
    return saving.current;
  }, [game, onLogout]);

  useEffect(() => {
    const id = setInterval(() => game.dirty && save(), AUTOSAVE_MS);
    return () => clearInterval(id);
  }, [game, save]);

  // save as soon as the day is over
  const dayOver = !!game.s.summary;
  useEffect(() => {
    if (dayOver) save();
  }, [dayOver, save]);

  // last chance when the tab closes
  useEffect(() => {
    const onHide = () => {
      if (game.dirty) api.saveGame(game.serialize(), true).then(() => { game.dirty = false; }, () => {});
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [game]);

  // ---------- cheat, help, keys ----------

  useEffect(() => {
    // the money cheat, for every player: addMoney(1000) in the browser console
    window.addMoney = (n) => {
      if (!game.addMoney(n)) {
        console.warn('addMoney needs a number other than 0, for example addMoney(1000)');
        return false;
      }
      save(); // keep it even if the page is closed right away
      console.info(`Cash is now ${game.s.cash}`);
      return game.s.cash;
    };
    // when the next rival store will be founded: viewNextRivalStoreCreationTime() in the console
    window.viewNextRivalStoreCreationTime = () => {
      const n = game.nextRivalTime();
      if (!n) {
        console.info('No rival is coming: there are already as many as there can be.');
        return null;
      }
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      const text = `Day ${n.day} (${days[weekday(n.day)]}) at ${n.time}`;
      console.info(`The next rival store will be founded on ${text}.`);
      return { day: n.day, weekday: days[weekday(n.day)], hour: Math.floor(n.minute / 60), minute: n.minute % 60, time: n.time, text };
    };
    // time skip: advanceTime(60) runs the game an hour forward
    window.advanceTime = (minutes) => {
      const r = game.advanceTime(minutes);
      if (!r) {
        console.warn('advanceTime needs a number of minutes above 0, for example advanceTime(60) for an hour');
        return null;
      }
      save();
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      const time = `${String(Math.floor(r.minute / 60)).padStart(2, '0')}:${String(r.minute % 60).padStart(2, '0')}`;
      const text = r.closed ? `Day ${r.day} (${days[weekday(r.day)]}), closed for the night` : `Day ${r.day} (${days[weekday(r.day)]}) at ${time}`;
      console.info(`It is now ${text}. Cash: ${game.s.cash}`);
      return { day: r.day, weekday: days[weekday(r.day)], time, closed: r.closed, cash: game.s.cash, text };
    };
    if (import.meta.env.DEV) window.wolly = game; // for debugging in the browser console
    return () => {
      delete window.addMoney;
      delete window.viewNextRivalStoreCreationTime;
      delete window.advanceTime;
      delete window.wolly;
    };
  }, [game, save]);

  useEffect(() => {
    if (!localStorage.getItem(HELP_SEEN)) setPanel({ kind: 'help' });
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, select, textarea')) return;
      if (e.key === 'Escape' && placing) {
        setPlacing(null);
      } else if ((e.key === 'r' || e.key === 'R') && placing) {
        setPlacing({ ...placing, rot: (placing.rot + 1) % 4 });
      } else if (e.key === 'p' || e.key === 'P') {
        game.paused = !game.paused;
        game.emit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, placing]);

  // ---------- actions ----------

  const closePanel = useCallback(() => {
    setPanel((p) => {
      if (p?.kind === 'help') localStorage.setItem(HELP_SEEN, '1');
      return null;
    });
  }, []);

  const openFurniture = useCallback((id) => setPanel({ kind: 'shelf', id }), []);
  const openComputer = useCallback(() => setPanel({ kind: 'computer' }), []);

  const startPlacing = (type) => {
    setPanel(null);
    setPlacing(placing?.type === type && !placing.moveId ? null : { type, rot: 0 });
  };

  const startMove = (f) => {
    setPanel(null);
    setPlacing({ type: f.type, rot: f.rot, moveId: f.id });
  };

  const placeAt = useCallback(({ x, z }) => {
    if (!placing) return;
    const ok = placing.moveId
      ? game.moveFurniture(placing.moveId, x, z, placing.rot)
      : game.place(placing.type, x, z, placing.rot);
    if (!ok) {
      game.notify('toast.cantPlace', {}, 'bad');
      game.emit();
      return;
    }
    // keep placing while more of the same are in the stockroom
    if (placing.moveId || game.s.inventory.furniture[placing.type] < 1) setPlacing(null);
  }, [game, placing]);

  const nextDay = () => {
    game.startNextDay();
    save();
  };

  const logout = async () => {
    await save();
    onLogout();
  };

  const s = game.s;
  return (
    <div className={`game ${placing ? 'is-placing' : ''}`}>
      <TopBar game={game} user={user} saveState={saveState}
        onHelp={() => setPanel({ kind: 'help' })} onNewGame={onNewGame} onLogout={logout}
        onAdmin={() => setPanel({ kind: 'admin' })} />
      <main className="stage">
        <Scene game={game} version={version} t={t} placing={placing}
          onPlaceAt={placeAt} onOpenFurniture={openFurniture} onOpenComputer={openComputer} onBuyLand={setLandToBuy}
          onRival={openRival} onPrison={openPrison} />
        <Banners game={game} placing={placing} onCancelPlacing={() => setPlacing(null)} />
        <Toasts game={game} version={version} />
      </main>
      <StockBar game={game} placing={placing} onPlace={startPlacing} />

      {panel?.kind === 'computer' && <ComputerPanel game={game} onClose={closePanel} onBuyLand={setLandToBuy} onPrison={openPrison} />}
      {prisonOpen && game.s.prison && <PrisonPanel game={game} onClose={closePrison} />}
      {landToBuy && <BuyLand game={game} plot={landToBuy} onClose={closeLand} />}
      {rivalPanel && <RivalDialog game={game} rivalId={rivalPanel.id} onClose={closeRival} />}
      {panel?.kind === 'shelf' && <ShelfPanel game={game} id={panel.id} onClose={closePanel} onMove={startMove} />}
      {panel?.kind === 'help' && <Help onClose={closePanel} />}
      {panel?.kind === 'admin' && user.admin && <AdminPanel user={user} onClose={closePanel} />}
      {s.summary && !s.gameOver && <DaySummary summary={s.summary} onNext={nextDay} hasGuard={game.hasGuard()} />}
      {s.gameOver && <GameOver cash={s.cash} onRestart={onNewGame} />}
    </div>
  );
}
