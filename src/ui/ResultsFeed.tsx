import { formatMultiplier } from '../board/theme';
import { useApp } from './app-context';
import { useI18n } from '../i18n/context';
import { binTint } from './format';
import { useGameState } from './game-context';

const FEED_SIZE = 15;

export function ResultsFeed() {
  const { t } = useI18n();
  const history = useGameState((s) => s.history);
  const recent = history.slice(0, FEED_SIZE);
  // street: the app's capsules, coloured hot / mid / low, the multiplier sign in front (×4)
  const street = useApp().prefs.skin === 'street';

  return (
    <ol className="feed" aria-label={t.recent}>
      {recent.length === 0 && <li className="feed__empty">{t.noResults}</li>}
      {recent.map((entry) => (
        <li
          key={entry.id}
          className={`feed__chip ${entry.multiplier >= 1 ? 'feed__chip--win' : 'feed__chip--loss'} feed__chip--${entry.multiplier >= 3 ? 'hot' : entry.multiplier >= 1 ? 'mid' : 'low'}`}
          style={{ ['--tint' as string]: binTint(entry) }}
        >
          {street
            ? `×${formatMultiplier(entry.multiplier, false)}`
            : formatMultiplier(entry.multiplier, true)}
        </li>
      ))}
    </ol>
  );
}
