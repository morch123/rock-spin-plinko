/**
 * The app that frames this page (Rock Spin) and the messages it gets from us («back», the currency switch).
 * They go only to the app's own address (review N7), never to '*': `?host=` carries it (the app passes its
 * origin), else the address of the page that opened the frame. Not framed, or no address known: nothing is sent.
 */
const originOf = (s: string | null | undefined): string | null => {
  if (!s) return null;
  try {
    const o = new URL(s).origin;
    return o === 'null' ? null : o;
  } catch {
    return null;
  }
};

export function hostOrigin(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
  referrer: string = typeof document !== 'undefined' ? document.referrer : '',
): string | null {
  return originOf(new URLSearchParams(search).get('host')) ?? originOf(referrer);
}

/** Sends a message to the framing app, at its address only. */
export function tellHost(message: unknown): void {
  if (typeof window === 'undefined' || window.parent === window) return;
  const origin = hostOrigin();
  if (origin) window.parent.postMessage(message, origin);
}
