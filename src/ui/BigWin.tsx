import { useEffect, useState } from 'react';
import { formatMultiplier } from '../board/theme';
import { useI18n } from '../i18n/context';
import { useApp } from './app-context';
import { BIG_WIN } from './effects';
import { useGame } from './game-context';
import { Lettered } from './Lettered';

interface Win {
  key: number;
  multiplier: number;
  payout: number;
  bet: number;
  cur: Currency;
}

type Currency = 'RC' | 'USDT';

/** The game's currency: the Rock Spin app frames the game with `cur=usdt` when the player plays in USDT; RC (the
 *  game's own balance) otherwise. The street burst throws the coins of that currency. */
const GAME_CURRENCY: Currency =
  new URLSearchParams(window.location.search).get('cur')?.toLowerCase() === 'usdt' ? 'USDT' : 'RC';

const DURATION = 2200;
/** Coins in the street burst (their paths are in street.css). */
const COINS = 10;

/** The dev panel (?dev=1) shows the banner without a real win: a window event with `{ multiplier, payout, bet?, cur? }`. */
export const BIGWIN_PREVIEW = 'plinko:bigwin-preview';

/**
 * Concert-poster celebration for ×10 and above. Never blocks the game:
 * pointer-events are off and the next big win simply replaces it.
 */
export function BigWin({ onHit }: { onHit: (active: boolean) => void }) {
  const { t, money } = useI18n();
  const game = useGame();
  // street: the multiplier sign goes in front, as on the results row (×50)
  const street = useApp().prefs.skin === 'street';
  const [win, setWin] = useState<Win | null>(null);

  useEffect(() => {
    let key = 0;
    let timer = 0;
    const show = (multiplier: number, payout: number, bet: number, cur = GAME_CURRENCY) => {
      key += 1;
      setWin({ key, multiplier, payout, bet, cur });
      onHit(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setWin(null);
        onHit(false);
      }, DURATION);
    };
    const off = game.on((event) => {
      if (event.type !== 'land' || event.entry.multiplier < BIG_WIN) return;
      show(event.entry.multiplier, event.entry.payout, event.entry.bet);
    });
    const onPreview = (event: Event) => {
      const { multiplier, payout, bet, cur } = (
        event as CustomEvent<Omit<Win, 'key' | 'bet' | 'cur'> & { bet?: number; cur?: Currency }>
      ).detail;
      show(multiplier, payout, bet ?? Math.round(payout / multiplier), cur);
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

  // street: the pieces of the Rock Spin app's Mines result window straight over the dimmed board, no plate (Karyna,
  // 15.12, on the poster with the neon tag and the sunset digits: «Крупный выигрыш не в наше. Стиле нужно
  // переделать»; of the three variants she took the one without the window: «наверное с»): the title in white italics
  // over the brush stroke, the multiplier in the app's win lettering, the net win in green with its coin, our R and
  // spade chips bursting from behind; since 16.12 the coins of the game's currency instead of the chips
  if (street) {
    return (
      <div
        key={win.key}
        className={`bigwin bigwin--${tier}${win.cur === 'USDT' ? ' bigwin--usdt' : ''}`}
        role="status"
        aria-live="assertive"
      >
        <div className="bigwin__flash" />
        <div className="bigwin__coins" aria-hidden="true">
          {Array.from({ length: COINS }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="bigwin__poster">
          <div className="bigwin__title">{title}</div>
          <Lettered className="bigwin__digits" value={mult} />
          {/* the net win, payout minus the stake, as in the app's Mines result («+1.25» at a 1.00 stake read as profit) */}
          <div className="bigwin__payout">
            <span>+{money(win.payout - win.bet)}</span>
            <small className="bigwin__unit">{win.cur}</small>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div key={win.key} className={`bigwin bigwin--${tier}`} role="status" aria-live="assertive">
      <div className="bigwin__flash" />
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
