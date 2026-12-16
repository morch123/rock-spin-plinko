// A number in the Rock Spin app's win lettering, glyph by glyph: the same digits as the app's Mines result and Fortune
// Wheel prize (src/assets/street/digit-*.webp, copied from the app). What has no glyph stays text.
const FILES = import.meta.glob<string>('../assets/street/digit-*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});
const URLS: Record<string, string> = {};
for (const [path, url] of Object.entries(FILES)) {
  const name = /digit-(\w+)\.webp$/.exec(path)?.[1];
  if (name) URLS[name] = url;
}

const GLYPH: Record<string, string> = { '×': 'x', '.': 'dot', ',': 'dot' };

export function Lettered({ className, value }: { className?: string; value: string }) {
  const chars = [...value];
  return (
    <span
      className={className}
      role="img"
      aria-label={value}
      style={{ ['--n' as string]: chars.length }}
    >
      {chars.map((c, i) => {
        const url = URLS[/\d/.test(c) ? c : (GLYPH[c] ?? '')];
        return url ? <img key={i} src={url} alt="" draggable={false} /> : <span key={i}>{c}</span>;
      })}
    </span>
  );
}
