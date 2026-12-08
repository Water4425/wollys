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
import ShelfPanel, { MainRegisterPanel } from '../ui/ShelfPanel.jsx';
import SettingsPanel from '../ui/SettingsPanel.jsx';
import { useNaturalWalk } from '../ui/settings.js';
import { BuyLand, DaySummary, GameOver, Help, RivalDialog } from '../ui/Dialogs.jsx';
import AdminPanel from '../ui/AdminPanel.jsx';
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
  const naturalWalk = useNaturalWalk();
  useEffect(() => { game.naturalWalk = naturalWalk; }, [game, naturalWalk]);
  const version = useSyncExternalStore(game.subscribe, game.getVersion);
  const [saveState, setSaveState] = useState('saved');
  const [panel, setPanel] = useState(null); // null | {kind: 'computer' | 'help' | 'admin'} | {kind: 'shelf', id}
  const [placing, setPlacing] = useState(null); // null | {type, rot, moveId?}
  const [landToBuy, setLandToBuy] = useState(null); // null | {px, pz}: asking to confirm
  const closeLand = useCallback(() => setLandToBuy(null), []);
  const [rivalPanel, setRivalPanel] = useState(null); // null | {id}: a rival store (or the launcher) was clicked
  const openRival = useCallback((id) => setRivalPanel({ id }), []);
  const closeRival = useCallback(() => setRivalPanel(null), []);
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
    // item cheats: viewItemIDList() shows every item with its id; addItemToInventory(id, n) adds n of it
    window.viewItemIDList = () => {
      const rows = game.itemList().map((it) => ({ id: it.id, key: it.key, kind: it.kind, inStock: it.have }));
      console.table(rows);
      return rows;
    };
    window.addItemToInventory = (id, n = 1) => {
      const it = game.addItem(id, n);
      if (!it) {
        console.warn('addItemToInventory needs an id from viewItemIDList() (its number or key) and an amount from 1 to 100000, e.g. addItemToInventory(1, 10)');
        return null;
      }
      save();
      console.info(`Stockroom now has ${it.have} × ${it.key}`);
      return it.have;
    };
    // removeRivalStore('Bear Barn'): the police raid that rival store; a game day later it is gone
    window.removeRivalStore = (name) => {
      const r = game.removeRivalStore(name);
      if (!r) {
        const names = game.s.rivals.filter((x) => x.status !== 'raided').map((x) => x.name);
        console.warn(names.length
          ? `removeRivalStore needs the name of one rival store (a unique start is enough): ${names.map((n) => `"${n}"`).join(', ')}`
          : 'There is no rival store to raid.');
        return null;
      }
      save();
      const time = `${String(Math.floor(r.endsMinute / 60)).padStart(2, '0')}:${String(r.endsMinute % 60).padStart(2, '0')}`;
      console.info(`🚔 The police are raiding ${r.name}. It is gone on day ${r.endsDay} at ${time}.`);
      return { name: r.name, gone: { day: r.endsDay, time } };
    };
    // time skip: advanceTime(60) runs the game an hour forward. It runs in slices of a few game
    // hours with a pause in between, so the page keeps responding during a long skip.
    window.advanceTime = (minutes) => {
      let left = Math.min(Number(minutes), 30 * 24 * 60);
      if (!Number.isFinite(left) || left <= 0) {
        console.warn('advanceTime needs a number of minutes above 0, for example advanceTime(60) for an hour');
        return null;
      }
      const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      const total = left;
      const wasPaused = game.paused;
      game.paused = true; // the real-time clock waits while we skip
      return new Promise((resolve) => {
        const slice = () => {
          const ask = Math.min(left, game.s.summary ? 720 + 240 : 240); // the night is 12 hours
          const r = game.advanceTime(ask);
          const used = r ? ask - r.left : 0;
          left -= used;
          if (r && left > 1e-6 && used > 0 && !game.s.gameOver) {
            if (total > 1440) console.info(`advanceTime: ${Math.round(((total - left) / total) * 100)}%`);
            setTimeout(slice, 0);
            return;
          }
          game.paused = wasPaused;
          game.emit();
          save();
          const minute = Math.floor(game.s.minute);
          const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
          const closed = !!game.s.summary;
          const day = game.s.day;
          const text = closed ? `Day ${day} (${days[weekday(day)]}), closed for the night` : `Day ${day} (${days[weekday(day)]}) at ${time}`;
          console.info(`It is now ${text}. Cash: ${game.s.cash}`);
          resolve({ day, weekday: days[weekday(day)], time, closed, cash: game.s.cash, text });
        };
        slice();
      });
    };
    if (import.meta.env.DEV) window.wolly = game; // for debugging in the browser console
    return () => {
      delete window.addMoney;
      delete window.removeRivalStore;
      delete window.viewNextRivalStoreCreationTime;
      delete window.advanceTime;
      delete window.viewItemIDList;
      delete window.addItemToInventory;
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
  const openRegister = useCallback(() => setPanel({ kind: 'register' }), []);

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
        onAdmin={() => setPanel({ kind: 'admin' })} onSettings={() => setPanel({ kind: 'settings' })} />
      <main className="stage">
        <Scene game={game} version={version} t={t} placing={placing}
          onPlaceAt={placeAt} onOpenFurniture={openFurniture} onOpenComputer={openComputer} onBuyLand={setLandToBuy}
          onRival={openRival} onOpenRegister={openRegister} />
        <Banners game={game} placing={placing} onCancelPlacing={() => setPlacing(null)} />
        <Toasts game={game} version={version} />
      </main>
      <StockBar game={game} placing={placing} onPlace={startPlacing} />

      {panel?.kind === 'register' && <MainRegisterPanel game={game} onClose={closePanel} />}
      {panel?.kind === 'computer' && <ComputerPanel game={game} onClose={closePanel} onBuyLand={setLandToBuy} />}
      {landToBuy && <BuyLand game={game} plot={landToBuy} onClose={closeLand} />}
      {rivalPanel && <RivalDialog game={game} rivalId={rivalPanel.id} onClose={closeRival} />}
      {panel?.kind === 'shelf' && <ShelfPanel game={game} id={panel.id} onClose={closePanel} onMove={startMove} />}
      {panel?.kind === 'help' && <Help onClose={closePanel} />}
      {panel?.kind === 'admin' && user.admin && <AdminPanel user={user} onClose={closePanel} />}
      {panel?.kind === 'settings' && <SettingsPanel onClose={closePanel} />}
      {s.summary && !s.gameOver && <DaySummary summary={s.summary} onNext={nextDay} hasGuard={game.hasGuard()} />}
      {s.gameOver && <GameOver cash={s.cash} onRestart={onNewGame} />}
    </div>
  );
}
