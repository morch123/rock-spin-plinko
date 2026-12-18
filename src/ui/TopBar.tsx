import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import emblemUrl from '../assets/emblem.webp';
import rcUrl from '../assets/street/rc.webp';
import usdtUrl from '../assets/street/usdt.webp';
import { useI18n } from '../i18n/context';
import { haptics } from '../platform/telegram';
import { useApp } from './app-context';
import { useCurrency, type Currency } from './currency';
import { useGame, useGameState } from './game-context';
import { useAnimatedNumber, usePrefersReducedMotion } from './hooks';
import { IconHistory, IconMenu, IconMute, IconSound } from './icons';
import { HistorySheet, MenuSheet } from './sheets';
import { Tour } from './Tour';
import { tellHost } from '../platform/host';

interface WinFlash {
  key: number;
  payout: number;
  tier: 'loss' | 'win' | 'big';
}

type OpenSheet = 'history' | 'menu' | 'rules' | null;

// the tour's mark carries an epoch: raising it shows the tour once more to every player (Rock Spin, 17.12: «сбить
// онбординги для всех»); the mark of the epoch before is cleared once
const TOUR_KEY = 'rock-spin:tour-seen@2';
try {
  window.localStorage.removeItem('rock-spin:tour-seen');
} catch {
  // private mode: nothing kept anyway
}

/** Opened inside the Rock Spin app (its game screen frames this page): the back button belongs to us then. */
const EMBEDDED =
  typeof window !== 'undefined' &&
  (window.parent !== window || new URLSearchParams(window.location.search).get('embed') === '1');
/** The app listens for this and closes the game screen. */
function leaveToApp() {
  tellHost({ type: 'rockspin:plinko-back' });
}

export function TopBar() {
  const { t } = useI18n();
  const { prefs, updatePrefs, sound } = useApp();
  const { switchable } = useCurrency();
  const [open, setOpen] = useState<OpenSheet>(null);
  // inside the Rock Spin app: the app's own game header — its balance capsule and USDT · RC switch (Karyna, 16.12:
  // «просто переключатель как и везде»), smaller round buttons (styles/street.css .topbar--app)
  const appHeader = prefs.skin === 'street' && EMBEDDED && switchable;

  // First visit: the tour starts by itself once the board has settled.
  useEffect(() => {
    let seen = true;
    try {
      seen = window.localStorage.getItem(TOUR_KEY) === '1';
    } catch {
      seen = true;
    }
    if (seen) return;
    const timer = window.setTimeout(() => setOpen((o) => o ?? 'rules'), 600);
    return () => window.clearTimeout(timer);
  }, []);

  const closeTour = () => {
    try {
      window.localStorage.setItem(TOUR_KEY, '1');
    } catch {
      // private mode: the tour simply shows again next time
    }
    setOpen(null);
  };

  return (
    <header className={appHeader ? 'topbar topbar--app' : 'topbar'}>
      {prefs.skin === 'street' && EMBEDDED && (
        <button type="button" className="back-btn" aria-label={t.back} onClick={leaveToApp}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      <div className="brand">
        <img className="brand__emblem" src={emblemUrl} alt="" width={44} height={44} />
        <span className="brand__name">Rock Spin</span>
      </div>
      <Balance app={appHeader} />
      <div className="topbar__actions">
        <button
          type="button"
          className="icon-btn"
          aria-label={prefs.sound ? t.soundOn : t.soundOff}
          aria-pressed={!prefs.sound}
          onClick={() => {
            sound.unlock();
            updatePrefs({ sound: !prefs.sound });
          }}
        >
          {prefs.sound ? <IconSound /> : <IconMute />}
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={t.history}
          onClick={() => setOpen('history')}
        >
          <IconHistory />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={t.menu}
          onClick={() => setOpen('menu')}
        >
          <IconMenu />
        </button>
      </div>
      {open === 'history' && <HistorySheet onClose={() => setOpen(null)} />}
      {open === 'menu' && (
        <MenuSheet onClose={() => setOpen(null)} onRules={() => setOpen('rules')} />
      )}
      {open === 'rules' && <Tour onClose={closeTour} />}
    </header>
  );
}

function Balance({ app }: { app: boolean }) {
  const { t, money } = useI18n();
  const game = useGame();
  const { cur, setCur } = useCurrency();
  const balance = useGameState((s) => s.balance);
  // the switch waits while balls are in the air or auto mode runs: each currency is a game of its own
  const busy = useGameState((s) => s.pending + s.balls > 0 || (s.auto?.running ?? false));
  const reducedMotion = usePrefersReducedMotion();
  const shown = useAnimatedNumber(balance, 450, reducedMotion);
  const [flash, setFlash] = useState<WinFlash | null>(null);
  const valueRef = useRef<HTMLSpanElement>(null);
  const text = app ? appMoney(money(Math.round(shown)), Math.round(shown), cur) : money(shown);

  // A long balance on a narrow screen gets a smaller font instead of pushing the buttons off the screen. The
  // digits are tabular, so only the length matters: fit again when it changes and when the screen does.
  useLayoutEffect(() => {
    const el = valueRef.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '';
      if (el.clientWidth === 0 || el.scrollWidth <= el.clientWidth) return;
      const size =
        parseFloat(getComputedStyle(el).fontSize) * (el.clientWidth / el.scrollWidth) * 0.98;
      el.style.fontSize = `${Math.max(10, Math.floor(size * 10) / 10)}px`;
    };
    let live = true;
    fit();
    // the web font comes later and is wider than the fallback
    void document.fonts?.ready.then(() => live && fit());
    window.addEventListener('resize', fit);
    return () => {
      live = false;
      window.removeEventListener('resize', fit);
    };
  }, [text.length]);

  // Each landing shows its payout next to the balance, coloured by how good it was.
  useEffect(() => {
    let key = 0;
    let timer = 0;
    const off = game.on((event) => {
      if (event.type !== 'land') return;
      const { payout, multiplier } = event.entry;
      key += 1;
      setFlash({ key, payout, tier: multiplier >= 10 ? 'big' : multiplier >= 1 ? 'win' : 'loss' });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setFlash(null), 1400);
    });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, [game]);

  const flashEl = flash && (
    <span key={flash.key} className={`balance__flash balance__flash--${flash.tier}`}>
      +{money(flash.payout)}
    </span>
  );

  if (app)
    return (
      <div className="hdr-cur">
        <span className="hdr-amount" aria-label={t.balance}>
          <img
            className="hdr-amount__coin"
            src={cur === 'USDT' ? usdtUrl : rcUrl}
            alt={cur}
            width={19}
            height={19}
          />
          <span ref={valueRef} className="hdr-amount__value" aria-live="polite">
            {text}
          </span>
          {flashEl}
        </span>
        <button
          type="button"
          className={cur === 'RC' ? 'cur-toggle is-rc' : 'cur-toggle'}
          role="switch"
          aria-checked={cur === 'RC'}
          aria-label={t.currency}
          disabled={busy}
          onClick={() => {
            haptics.select();
            setCur(cur === 'USDT' ? 'RC' : 'USDT');
          }}
        >
          <span className="cur-toggle__thumb" aria-hidden="true" />
          <span className={cur === 'USDT' ? 'is-on' : undefined}>USDT</span>
          <span className={cur === 'RC' ? 'is-on' : undefined}>RC</span>
        </button>
      </div>
    );

  return (
    <div className="balance" aria-label={t.balance}>
      <span className="balance__label">{t.balance}</span>
      <span ref={valueRef} className="balance__value" aria-live="polite">
        {text}
        <span className="balance__unit"> {cur}</span>
      </span>
      {flashEl}
    </div>
  );
}

/** As in the app's header: USDT always with its cents, RC in whole coins unless there is a fraction. */
function appMoney(text: string, cents: number, cur: Currency): string {
  return cur === 'RC' && cents % 100 === 0 ? text.slice(0, -3) : text;
}
