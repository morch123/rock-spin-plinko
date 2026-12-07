import { useEffect, useState } from 'react';
import { formatMultiplier } from '../board/theme';
import { useI18n } from '../i18n/context';
import { useApp } from './app-context';
import { BIG_WIN } from './effects';
import { useGame } from './game-context';

interface Win {
  key: number;
  multiplier: number;
  payout: number;
}

const DURATION = 2200;
/** Coins in the street burst (their paths are in street.css). */
const COINS = 10;

/** The dev panel (?dev=1) shows the banner without a real win: a window event with `{ multiplier, payout }`. */
export const BIGWIN_PREVIEW = 'plinko:bigwin-preview';

/**
 * Concert-poster celebration for ×10 and above. Never blocks the game:
 * pointer-events are off and the next big win simply replaces it.
 */
export function BigWin({ onHit }: { onHit: (active: boolean) => void }) {
  const { t, money } = useI18n();
  const game = useGame();
  // street: the multiplier sign goes in front, as on the results row (×50), and a handful of coins bursts out
  const street = useApp().prefs.skin === 'street';
  const [win, setWin] = useState<Win | null>(null);

  useEffect(() => {
    let key = 0;
    let timer = 0;
    const show = (multiplier: number, payout: number) => {
      key += 1;
      setWin({ key, multiplier, payout });
      onHit(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setWin(null);
        onHit(false);
      }, DURATION);
    };
    const off = game.on((event) => {
      if (event.type !== 'land' || event.entry.multiplier < BIG_WIN) return;
      show(event.entry.multiplier, event.entry.payout);
    });
    const onPreview = (event: Event) => {
      const { multiplier, payout } = (event as CustomEvent<Omit<Win, 'key'>>).detail;
      show(multiplier, payout);
    };
    window.addEventListener(BIGWIN_PREVIEW, onPreview);
    return () => {
      off();
      window.removeEventListener(BIGWIN_PREVIEW, onPreview);
      window.clearTimeout(timer);
    };
  }, [game, onHit]);

  if (!win) return null;
  const title = win.multiplier >= 250 ? t.epicWin : win.multiplier >= 50 ? t.megaWin : t.bigWin;
  const tier = win.multiplier >= 250 ? 'epic' : win.multiplier >= 50 ? 'mega' : 'big';
  const mult = street
    ? `×${formatMultiplier(win.multiplier, false)}`
    : formatMultiplier(win.multiplier, true);

  return (
    <div key={win.key} className={`bigwin bigwin--${tier}`} role="status" aria-live="assertive">
      <div className="bigwin__flash" />
      {street && (
        <div className="bigwin__coins" aria-hidden="true">
          {Array.from({ length: COINS }, (_, i) => (
            <i key={i} />
          ))}
        </div>
      )}
      <div className="bigwin__poster">
        <div className="bigwin__title">{title}</div>
        <div className="bigwin__mult" data-text={mult}>
          {mult}
        </div>
        <div className="bigwin__payout">
          +{money(win.payout)}
          <span className="bigwin__unit"> RC</span>
        </div>
      </div>
    </div>
  );
}
