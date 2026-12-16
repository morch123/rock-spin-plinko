import { createContext, useContext } from 'react';

export type Currency = 'RC' | 'USDT';

/**
 * The currency the Rock Spin app framed the game with (`&cur=rc|usdt`). Inside the app the game plays in both, with the
 * app's USDT · RC switch in its header, one demo balance per currency; on its own (no `cur`) it plays RC only.
 */
const URL_CUR =
  typeof window === 'undefined'
    ? null
    : new URLSearchParams(window.location.search).get('cur')?.toLowerCase();
export const APP_CUR: Currency | null =
  URL_CUR === 'usdt' ? 'USDT' : URL_CUR === 'rc' ? 'RC' : null;

export interface CurrencyState {
  cur: Currency;
  /** framed by the app: the switch is shown */
  switchable: boolean;
  setCur: (cur: Currency) => void;
}

export const CurrencyContext = createContext<CurrencyState>({
  cur: 'RC',
  switchable: false,
  setCur: () => {},
});

export function useCurrency(): CurrencyState {
  return useContext(CurrencyContext);
}

/** A dictionary text with `{cur}` in it, for the current currency. */
export const withCur = (text: string, cur: Currency): string => text.replaceAll('{cur}', cur);
