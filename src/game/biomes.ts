export interface BiomePalette {
  name: string;
  skyTop: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  farRidge: string;
  midTrees: string;
  nearTrees: string;
  trunkDark: string;
  trunkLight: string;
  foliageDark: string;
  foliageLight: string;
  groundTop: string;
  groundDeep: string;
  moteColor: string;
}

export const BIOMES: BiomePalette[] = [
  {
    name: 'Sunlit Canopy',
    skyTop: '#163529',
    skyBottom: '#6a9873',
    sunColor: '#f7e3a1',
    sunGlow: 'rgba(247, 227, 161, 0.16)',
    farRidge: '#244b39',
    midTrees: '#1a3b2b',
    nearTrees: '#122a1e',
    trunkDark: '#2f2218',
    trunkLight: '#523b2a',
    foliageDark: '#1c442c',
    foliageLight: '#497d4c',
    groundTop: '#3f6e40',
    groundDeep: '#16271a',
    moteColor: 'rgba(255, 240, 179, 0.55)',
  },
  {
    name: 'Amber Grove',
    skyTop: '#2f221c',
    skyBottom: '#c27f4e',
    sunColor: '#ffd48a',
    sunGlow: 'rgba(255, 198, 112, 0.18)',
    farRidge: '#473026',
    midTrees: '#36231a',
    nearTrees: '#261812',
    trunkDark: '#2b1b14',
    trunkLight: '#543425',
    foliageDark: '#6b361e',
    foliageLight: '#ba6e2c',
    groundTop: '#7d5027',
    groundDeep: '#24160e',
    moteColor: 'rgba(255, 214, 140, 0.55)',
  },
  {
    name: 'Twilight Hollow',
    skyTop: '#111b2b',
    skyBottom: '#3e5c70',
    sunColor: '#e0d2b4',
    sunGlow: 'rgba(180, 216, 224, 0.13)',
    farRidge: '#1a2c3d',
    midTrees: '#13222e',
    nearTrees: '#0c161f',
    trunkDark: '#1c1d24',
    trunkLight: '#333642',
    foliageDark: '#16343b',
    foliageLight: '#2e6369',
    groundTop: '#244b4f',
    groundDeep: '#0d191e',
    moteColor: 'rgba(173, 240, 224, 0.6)',
  },
  {
    name: 'Moonlit Woods',
    skyTop: '#0b1817',
    skyBottom: '#26534c',
    sunColor: '#d9f2e6',
    sunGlow: 'rgba(128, 229, 200, 0.15)',
    farRidge: '#132b28',
    midTrees: '#0e221f',
    nearTrees: '#081614',
    trunkDark: '#1b201e',
    trunkLight: '#313d38',
    foliageDark: '#113a33',
    foliageLight: '#2d7a69',
    groundTop: '#246656',
    groundDeep: '#091a16',
    moteColor: 'rgba(145, 255, 220, 0.65)',
  },
];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function lerpHex(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function interpolateBiome(a: BiomePalette, b: BiomePalette, t: number): BiomePalette {
  if (t <= 0.001) return a;
  if (t >= 0.999) return b;
  return {
    name: t < 0.5 ? a.name : b.name,
    skyTop: lerpHex(a.skyTop, b.skyTop, t),
    skyBottom: lerpHex(a.skyBottom, b.skyBottom, t),
    sunColor: lerpHex(a.sunColor, b.sunColor, t),
    sunGlow: t < 0.5 ? a.sunGlow : b.sunGlow,
    farRidge: lerpHex(a.farRidge, b.farRidge, t),
    midTrees: lerpHex(a.midTrees, b.midTrees, t),
    nearTrees: lerpHex(a.nearTrees, b.nearTrees, t),
    trunkDark: lerpHex(a.trunkDark, b.trunkDark, t),
    trunkLight: lerpHex(a.trunkLight, b.trunkLight, t),
    foliageDark: lerpHex(a.foliageDark, b.foliageDark, t),
    foliageLight: lerpHex(a.foliageLight, b.foliageLight, t),
    groundTop: lerpHex(a.groundTop, b.groundTop, t),
    groundDeep: lerpHex(a.groundDeep, b.groundDeep, t),
    moteColor: t < 0.5 ? a.moteColor : b.moteColor,
  };
}
