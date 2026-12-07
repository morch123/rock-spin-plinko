import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import emblemUrl from '../assets/emblem.webp';
import { useI18n } from '../i18n/context';
import { useApp } from './app-context';
import { useGame, useGameState } from './game-context';
import { useAnimatedNumber, usePrefersReducedMotion } from './hooks';
import { IconHistory, IconMenu, IconMute, IconSound } from './icons';
import { HistorySheet, MenuSheet } from './sheets';
import { Tour } from './Tour';

interface WinFlash {
  key: number;
  payout: number;
  tier: 'loss' | 'win' | 'big';
}

type OpenSheet = 'history' | 'menu' | 'rules' | null;

const TOUR_KEY = 'rock-spin:tour-seen';

/** Opened inside the Rock Spin app (its game screen frames this page): the back button belongs to us then. */
const EMBEDDED =
  typeof window !== 'undefined' &&
  (window.parent !== window || new URLSearchParams(window.location.search).get('embed') === '1');
/** The app listens for this and closes the game screen. */
function leaveToApp() {
  window.parent.postMessage({ type: 'rockspin:plinko-back' }, '*');
}

export function TopBar() {
  const { t } = useI18n();
  const { prefs, updatePrefs, sound } = useApp();
  const [open, setOpen] = useState<OpenSheet>(null);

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
    <header className="topbar">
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
      <Balance />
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

function Balance() {
  const { t, money } = useI18n();
  const game = useGame();
  const balance = useGameState((s) => s.balance);
  const reducedMotion = usePrefersReducedMotion();
  const shown = useAnimatedNumber(balance, 450, reducedMotion);
  const [flash, setFlash] = useState<WinFlash | null>(null);
  const valueRef = useRef<HTMLSpanElement>(null);
  const text = money(shown);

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

  return (
    <div className="balance" aria-label={t.balance}>
      <span className="balance__label">{t.balance}</span>
      <span ref={valueRef} className="balance__value" aria-live="polite">
        {text}
        <span className="balance__unit"> RC</span>
      </span>
      {flash && (
        <span key={flash.key} className={`balance__flash balance__flash--${flash.tier}`}>
          +{money(flash.payout)}
        </span>
      )}
    </div>
  );
}
