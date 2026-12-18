/**
 * Locked Visual Themes (Dark: Slate & Mist, Light: Warm Parchment)
 * + Locked Pure Minimal · 3px Pure Rainshadow Physics with Harsh 1px-Cell Pixel Shadow
 * + Three Scroll-Release Transition Modes for the unified Reading Shelter system.
 */

export const THEMES = {
  dark: {
    id: 'dark',
    label: 'Dark · Slate & Mist',
    bg: '#11161c',
    text: '#e6ecf2',
    textMuted: '#8a99a8',
    textFaint: '#596775',
    accent: '#8cb8d8',
    accentSoft: 'rgba(140, 184, 216, 0.12)',
    controlBorder: 'rgba(140, 184, 216, 0.24)',
    controlHover: 'rgba(140, 184, 216, 0.1)',
    hudBg: 'rgba(17, 22, 28, 0.88)',
    debugStroke: 'rgba(140, 184, 216, 0.35)',
    rainColors: {
      dropColor: [132, 174, 206],
      dropAlpha: 0.42,
      splashColor: [192, 224, 248],
      splashAlpha: 0.9,
      rimColor: [164, 204, 232],
      shadowColor: [4, 7, 11],
      shadowStrength: 0.72,
      layeredAlpha: { backdrop: 0.24, backdropBehindText: 0.55, bright: 0.66, brightBehindText: 0.36 },
    },
  },
  light: {
    id: 'light',
    label: 'Light · Warm Parchment',
    bg: '#f2efe9',
    text: '#1c2026',
    textMuted: '#5b636e',
    textFaint: '#8b9199',
    accent: '#4a6278',
    accentSoft: 'rgba(74, 98, 120, 0.09)',
    controlBorder: 'rgba(74, 98, 120, 0.24)',
    controlHover: 'rgba(74, 98, 120, 0.08)',
    hudBg: 'rgba(242, 239, 233, 0.92)',
    debugStroke: 'rgba(74, 98, 120, 0.38)',
    rainColors: {
      dropColor: [48, 76, 104],
      dropAlpha: 0.56,
      splashColor: [34, 62, 92],
      splashAlpha: 0.94,
      rimColor: [56, 82, 108],
      shadowColor: [128, 122, 112],
      shadowStrength: 0.18,
      layeredAlpha: { backdrop: 0.17, backdropBehindText: 0.55, bright: 0.56, brightBehindText: 0.28 },
    },
  },
};

export const BASE_RAIN_PHYSICS = {
  mode: 'pureShadow',
  passThroughChance: 0,
  enableRunoffDrips: false,
  runoffDripChance: 0,
  pixelSize: 3,
  slantDeg: 8,
  density: 1.3,
  speed: 450,
  dropLength: 15,
  rimDecay: 0.24,
  splashCount: 3,
  splashBounciness: 0.9,
  splashLifeMin: 0.14,
  splashLifeSpan: 0.12,
  cursorUmbrella: true,
  shadowStyle: 'harshPixel',
  transitionMode: 'porosity',
  // Single-column (phone) rain: see layeredQuery in engine.js.
  // count is drops on a 390x844 screen; backdrop values scale speed and dropLength.
  layered: {
    count: 170,
    brightShare: 0.6,
    backdropSpeed: 0.55,
    backdropLength: 2,
    splashScale: 1.3,
    // How often a bright drop breaks on a ledge instead of passing it
    catchChance: { title: 0.7, lead: 0.65, text: 0.45 },
  },
};

export const TRANSITION_MODES = {
  porosity: {
    id: 'porosity',
    shortLabel: '01 · Gradual Porosity',
    tagline: 'Rain progressively slips in front of dimming blocks as they scroll out of reading range',
  },
  curtain: {
    id: 'curtain',
    shortLabel: '02 · Curtain Wipe',
    tagline: 'The roof sweeps open from right to left as a block scrolls up, handing rain cleanly to the next block',
  },
  mist: {
    id: 'mist',
    shortLabel: '03 · Soft Mist',
    tagline: 'Splashes gently soften on exiting blocks while rain fades smoothly in front of them',
  },
};

export const TRANSITION_ORDER = ['porosity', 'curtain', 'mist'];
