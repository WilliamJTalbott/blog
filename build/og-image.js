/**
 * Link-preview (Open Graph) image generator, 1200×630 PNG.
 *
 * Same idea as the site: the text has no box of its own. Pixel rain falls at
 * the site's 8° slant, splashes off the top edge of the text block and leaves
 * a dry rainshadow beneath it, so the block is only "drawn" by the weather.
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import { THEMES, BASE_RAIN_PHYSICS } from '../src/rain/spikes.js';

const require = createRequire(import.meta.url);
const font = (pkg, file) => readFileSync(require.resolve(`@fontsource/${pkg}/files/${file}`));

const FONTS = [
  { name: 'Newsreader', data: font('newsreader', 'newsreader-latin-500-normal.woff'), weight: 500, style: 'normal' },
  { name: 'JetBrains Mono', data: font('jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff'), weight: 400, style: 'normal' },
];

const W = 1200;
const H = 630;
const PX = 4; // a touch larger than the site's 3px so it survives preview downscaling
const TAN = Math.tan((BASE_RAIN_PHYSICS.slantDeg * Math.PI) / 180);
const T = THEMES.dark;
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

const LEFT = 96;
const TOP = 196;
const MAX_TEXT_W = 980;

/** Deterministic RNG so a post's image only changes when its title does. */
function rng(seedText) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function titleSize(title) {
  if (title.length <= 26) return 76;
  if (title.length <= 46) return 66;
  return 54;
}

/** Rough greedy wrap so we know where the (invisible) text block ends. */
function estimateBlock(title, size) {
  const charW = size * 0.49; // Newsreader average glyph width
  const words = title.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (next.length * charW > MAX_TEXT_W && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  lines.push(line);
  const width = Math.min(MAX_TEXT_W, Math.max(...lines.map((l) => l.length * charW), 420));
  return { width, lines: lines.length };
}

function rainSvg({ seed, shelters }) {
  const rand = rng(seed);
  const snap = (v) => Math.round(v / PX) * PX;
  const sheltered = (x, y) =>
    shelters.some((s) => {
      if (y < s.top) return false;
      const shift = (y - s.top) * TAN; // shadow drifts downwind (left) as it falls
      return x >= s.left - shift && x <= s.right - shift;
    });

  const cells = [];
  const drops = 620;
  for (let i = 0; i < drops; i++) {
    const len = 4 + Math.floor(rand() * 6);
    const x0 = -40 + rand() * (W + 160);
    const y0 = -30 + rand() * (H + 30);
    const alpha = T.rainColors.dropAlpha * (0.55 + rand() * 0.45);
    for (let k = 0; k < len; k++) {
      const y = y0 + k * PX;
      const x = x0 - k * PX * TAN;
      if (sheltered(x, y)) break;
      // tail fades out, head is brightest
      const a = alpha * (0.35 + (0.65 * (k + 1)) / len);
      cells.push(`<rect x="${snap(x)}" y="${snap(y)}" width="${PX}" height="${PX}" fill="${rgba(T.rainColors.dropColor, a.toFixed(3))}"/>`);
    }
  }

  // Impacts along each shelter's top edge: a bright rim cell plus a few splash pixels.
  for (const s of shelters) {
    for (let x = s.left + rand() * 16; x < s.right; x += 18 + rand() * 30) {
      const rimA = 0.5 + rand() * 0.4;
      cells.push(`<rect x="${snap(x)}" y="${snap(s.top - PX)}" width="${PX}" height="${PX}" fill="${rgba(T.rainColors.rimColor, rimA.toFixed(2))}"/>`);
      const splashes = 1 + Math.floor(rand() * BASE_RAIN_PHYSICS.splashCount);
      for (let j = 0; j < splashes; j++) {
        const dx = (rand() - 0.5) * 22 - 3;
        const dy = 2 + rand() * 14;
        const a = T.rainColors.splashAlpha * (0.4 + rand() * 0.6);
        cells.push(`<rect x="${snap(x + dx)}" y="${snap(s.top - PX - dy)}" width="${PX}" height="${PX}" fill="${rgba(T.rainColors.splashColor, a.toFixed(2))}"/>`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${T.bg}"/>${cells.join('')}</svg>`;
}

/**
 * @param {{ title: string, eyebrow: string, seed?: string }} opts
 * @returns {Buffer} PNG bytes
 */
export async function renderOgImage({ title, eyebrow, seed = title }) {
  const size = titleSize(title);
  const block = estimateBlock(title, size);
  const footerTop = H - 64 - 26;

  const shelters = [
    // The footer sits inside this block's rainshadow, so it stays dry too.
    { left: LEFT - 14, right: LEFT + block.width + 14, top: TOP - 16 },
  ];
  const bg = `data:image/svg+xml;base64,${Buffer.from(rainSvg({ seed, shelters })).toString('base64')}`;

  const node = {
    type: 'div',
    props: {
      style: { width: W, height: H, display: 'flex', position: 'relative', backgroundColor: T.bg },
      children: [
        { type: 'img', props: { src: bg, width: W, height: H, style: { position: 'absolute', left: 0, top: 0 } } },
        {
          type: 'div',
          props: {
            style: { position: 'absolute', left: LEFT, top: TOP, width: MAX_TEXT_W, display: 'flex', flexDirection: 'column' },
            children: [
              {
                type: 'div',
                props: {
                  style: { fontFamily: 'JetBrains Mono', fontSize: 22, letterSpacing: 2, color: T.textMuted, textTransform: 'uppercase', marginBottom: 22 },
                  children: eyebrow,
                },
              },
              {
                type: 'div',
                props: {
                  style: { fontFamily: 'Newsreader', fontWeight: 500, fontSize: size, lineHeight: 1.12, color: T.text, letterSpacing: -0.5, textWrap: 'balance' },
                  children: title,
                },
              },
            ],
          },
        },
        {
          type: 'div',
          props: {
            style: { position: 'absolute', left: LEFT, top: footerTop, display: 'flex', alignItems: 'center', fontFamily: 'JetBrains Mono', fontSize: 24, color: T.accent },
            children: 'williamtalbott.com',
          },
        },
      ],
    },
  };

  const svg = await satori(node, { width: W, height: H, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
}

/** Rasterize an SVG string (used for the apple-touch-icon). */
export function svgToPng(svg, size) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
}
