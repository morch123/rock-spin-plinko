/**
 * «Street» board — the Rock Spin app's look (approved mockup «Стена», 2026-11-28): pearl pegs on gold studs fixed
 * straight into a night brick wall, gold-rimmed cups on a polished shelf, the multipliers on a dark label strip under
 * the shelf, and the game's painted «Plinko» title in the free space above the pyramid.
 *
 * Proportions are measured on the mockup (RockSpin-app-art/plinko-mockups): with 12 rows on a 390-pt-wide screen every
 * part lands where it is there; other row counts follow the same ratios. The layout is built bottom-up, so the label
 * strip always ends at the bottom of the canvas (the results row follows right under it) and spare height goes to the
 * title.
 */
import ballUrl from '../assets/street/ball.webp';
import cup0Url from '../assets/street/cup-0.webp';
import cup1Url from '../assets/street/cup-1.webp';
import cup2Url from '../assets/street/cup-2.webp';
import cup3Url from '../assets/street/cup-3.webp';
import cup4Url from '../assets/street/cup-4.webp';
import pegLitUrl from '../assets/street/peg-lit.webp';
import pegUrl from '../assets/street/peg.webp';
import shelfUrl from '../assets/street/shelf.webp';
import titleUrl from '../assets/street/title.webp';
import type { BoardGeometry } from './geometry';

/** Cups fill the width but for this margin on each side (pt). */
const CUP_MARGIN = 5;
/** Peg pitch / cup pitch. The mockup had the pyramid narrower than the row of cups (pegs 25 pt apart, cups 29.2), so
 *  the outer cups stood beyond the last row and looked out of reach (Karyna, 16.12: «крайние рюмочки, такое ощущение,
 *  будто туда попасть вообще нереально», «рюмочки надо немного ближе 1 к 1 поставить»): now one cup under each gap. */
const PEG_TO_CUP = 1;
/** The row of cups (and so the pyramid's base) takes this share of the width between the margins: a little narrower
 *  than the old row of cups, a little wider than the old pyramid. */
const WIDTH_USE = 0.91;
/** Row gap / peg pitch: the pyramid a little taller than on the mockup (0.83; 16.12: «треугольник, чтобы он был
 *  немного выше»). */
const ROW_RATIO = 0.86;
/** From the spawn point to row 0, in peg pitches. */
const SPAWN = 0.9;
/** From the last row of pegs to the cup rims, in peg pitches. */
const LAST_ROW_TO_CUPS = 0.97;
/** Cup width / cup pitch; cup height / width (the sprite). */
const CUP_W = 0.92;
const CUP_ASPECT = 195 / 168;
/** Short screens: rows may come this close together (in pitches) before the pegs get smaller. */
const MIN_ROW_RATIO = 0.64;
/** Air above the spawn point when there is no title (pt). */
const TOP_AIR = 6;
/** Shelf under the cups and the label strip under the shelf (pt). */
const SHELF_H = 5;
const SHELF_OVERHANG = 2;
const STRIP_GAP = 3;
const STRIP_H = 22;
/** The title: largest and smallest height (pt), its aspect and the air under it before the spawn point. */
const TITLE_MAX = 92;
const TITLE_MIN = 40;
const TITLE_ASPECT = 720 / 370;
const TITLE_GAP = 8;

/** Peg sprite: pearl centre within the sprite, and sprite width per peg pitch (pearl ≈ 0.46 of the pitch, as on the mockup). */
export const PEG_SPRITE = { cx: 0.5, cy: 78 / 197, aspect: 197 / 160, perPitch: 0.52 };
/** Ball sprite width per peg pitch. */
export const BALL_PER_PITCH = 0.63;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StreetLayout {
  cupW: number;
  cupH: number;
  shelf: Box;
  strip: Box;
  /** null when the screen is too short for it */
  title: Box | null;
}

export function computeStreetGeometry(
  width: number,
  height: number,
  rows: number,
): { geometry: BoardGeometry; layout: StreetLayout } {
  // The board keeps the mockup's shape on every screen: the cups stay tied to the pegs (PEG_TO_CUP), so the outer cups
  // stand just beyond the pyramid's last row as on the mockup. On a wide enough screen the cups fill the width. What
  // gives way on a short one, in this order: the title (it takes only the height that is left), then the room between
  // rows (down to MIN_ROW_RATIO of the pitch), and then the whole board — pegs, cups, shelf and strip together — gets
  // smaller and stays centred (Karyna, 15.12, 375×600: «тут явно что то не так» — the cups used to keep the full width
  // while only the pegs shrank, so two cups on each side stood out past the pyramid). The digits shrink to their cups.
  const fixed = SHELF_H + STRIP_GAP + STRIP_H;
  /** cup height per peg pitch */
  const cupPerPeg = (CUP_W * CUP_ASPECT) / PEG_TO_CUP;
  let s = ((width - 2 * CUP_MARGIN) / (rows + 1)) * PEG_TO_CUP * WIDTH_USE;
  let ratio = ROW_RATIO;
  /** height from the top of the canvas to the bottom: the ball's spawn point and a little air above row 0, the rows,
   *  the drop into the cups, the cups, the shelf and the strip */
  const needed = (pitch: number, r: number) =>
    pitch * (SPAWN + (rows - 1) * r + LAST_ROW_TO_CUPS + cupPerPeg) + TOP_AIR + fixed;
  if (needed(s, ratio) > height) {
    ratio = Math.max(
      MIN_ROW_RATIO,
      (height - TOP_AIR - fixed - s * (SPAWN + LAST_ROW_TO_CUPS + cupPerPeg)) / ((rows - 1) * s),
    );
    if (needed(s, ratio) > height) {
      s = Math.max(
        4,
        (height - TOP_AIR - fixed) / (SPAWN + (rows - 1) * ratio + LAST_ROW_TO_CUPS + cupPerPeg),
      );
    }
  }
  const cupPitch = s / PEG_TO_CUP;
  const cupW = cupPitch * CUP_W;
  const ch = cupW * CUP_ASPECT;
  const rowGap = s * ratio;
  const centerX = width / 2;
  const half = ((rows + 1) * cupPitch) / 2;

  const stripY = height - STRIP_H;
  const shelfY = stripY - STRIP_GAP - SHELF_H;
  const cupTop = shelfY + 1 - ch; // cups stand on the shelf
  const lastRowY = cupTop - s * LAST_ROW_TO_CUPS;
  const topY = lastRowY - (rows - 1) * rowGap;
  const spawnY = topY - s * SPAWN;

  // the title is centred between the top of the canvas and the first row (half a pitch of air above the row),
  // and always ends above the ball's spawn point
  const room = topY - s * 0.5;
  const titleH = Math.min(TITLE_MAX, 2 * (spawnY - TITLE_GAP) - room);
  const title =
    titleH >= TITLE_MIN
      ? {
          w: titleH * TITLE_ASPECT,
          h: titleH,
          x: centerX - (titleH * TITLE_ASPECT) / 2,
          y: (room - titleH) / 2,
        }
      : null;

  return {
    geometry: {
      width,
      height,
      rows,
      spacing: s,
      rowGap,
      pegRadius: Math.max(2.5, s * 0.19),
      ballRadius: Math.max(3.5, s * 0.27),
      centerX,
      spawnY,
      topY,
      binTop: cupTop,
      binHeight: ch,
      binWidth: cupW,
      binPitch: cupPitch,
      labelsBottom: stripY + STRIP_H,
    },
    layout: {
      cupW,
      cupH: ch,
      shelf: {
        x: centerX - half - SHELF_OVERHANG,
        y: shelfY,
        w: 2 * (half + SHELF_OVERHANG),
        h: SHELF_H,
      },
      strip: { x: centerX - half + 2, y: stripY, w: 2 * half - 4, h: STRIP_H },
      title,
    },
  };
}

/** Hot to cool: 0 gold … 4 plum. The cup colour and the digit colour of a multiplier. */
export function streetTier(m: number): 0 | 1 | 2 | 3 | 4 {
  if (m >= 10) return 0;
  if (m >= 2) return 1;
  if (m >= 1) return 2;
  if (m >= 0.5) return 3;
  return 4;
}

/** Digit colours on the label strip, by tier (the app's palette). */
export const STRIP_INK = ['#ffc061', '#ff9466', '#ff86c2', '#d8cfe0', '#a99db0'] as const;

export interface StreetSprites {
  peg: HTMLImageElement;
  pegLit: HTMLImageElement;
  ball: HTMLImageElement;
  shelf: HTMLImageElement;
  title: HTMLImageElement;
  cups: HTMLImageElement[];
}

/** Loads every street sprite; resolves when all are decoded. */
export async function loadStreetSprites(): Promise<StreetSprites> {
  const load = (url: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  const [peg, pegLit, ball, shelf, title, cups] = await Promise.all([
    load(pegUrl),
    load(pegLitUrl),
    load(ballUrl),
    load(shelfUrl),
    load(titleUrl),
    Promise.all([cup0Url, cup1Url, cup2Url, cup3Url, cup4Url].map(load)),
  ]);
  return { peg, pegLit, ball, shelf, title, cups };
}
