import { describe, expect, it } from 'vitest';
import { hostOrigin } from './host';

describe('hostOrigin', () => {
  it('takes the address the app passes in ?host=', () => {
    expect(
      hostOrigin('?skin=street&host=https%3A%2F%2Fstaging.rockspin.ats-buildspace.net', ''),
    ).toBe('https://staging.rockspin.ats-buildspace.net');
  });

  it('keeps only the origin of a longer address', () => {
    expect(hostOrigin('?host=https%3A%2F%2Fapp.example%3A8443%2Fpath%3Fq%3D1', '')).toBe(
      'https://app.example:8443',
    );
  });

  it('falls back to the page that opened the frame', () => {
    expect(hostOrigin('?skin=street', 'https://rock-spin-app.vercel.app/')).toBe(
      'https://rock-spin-app.vercel.app',
    );
  });

  it('prefers ?host= over the referrer', () => {
    expect(hostOrigin('?host=http%3A%2F%2Flocalhost%3A5180', 'https://other.example/')).toBe(
      'http://localhost:5180',
    );
  });

  it('knows no address: nothing to send to', () => {
    expect(hostOrigin('', '')).toBeNull();
    expect(hostOrigin('?host=not-a-url', '')).toBeNull();
    expect(hostOrigin('?host=null', 'about:blank')).toBeNull();
  });
});
