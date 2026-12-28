/**
 * Generates the installable-app icons in public/icons from the brand mark.
 *
 * Run after changing the logo:  node scripts/generate-app-icons.mjs
 * The PNGs are committed, so the build does not depend on this script.
 *
 *   icon-192.png / icon-512.png  — "any" icons: the rounded tile on transparent
 *   maskable-512.png             — full-bleed square; the mark sits inside the
 *                                  80% safe zone Android may crop to a circle
 *   apple-touch-icon.png (180)   — opaque square (iOS rounds corners itself)
 *   badge-96.png                 — white mark on transparent for the Android
 *                                  status bar, which shows badges as a silhouette
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT_DIR = path.join(process.cwd(), 'public', 'icons');
const BRAND_FROM = '#FE8029';
const BRAND_TO = '#FF9F5A';

/** The mark on a 32-unit grid, as in public/logo.svg. `scale` shrinks the white square (maskable safe zone). */
function markSvg({ size, roundedTile, scale = 1 }) {
  const tile = roundedTile ? 'rx="10"' : '';
  const square = 12 * scale;
  const offset = (32 - square) / 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BRAND_FROM}"/><stop offset="1" stop-color="${BRAND_TO}"/></linearGradient></defs>
  <rect width="32" height="32" ${tile} fill="url(#t)"/>
  <rect x="${offset}" y="${offset}" width="${square}" height="${square}" rx="${4 * scale}" fill="#FFFFFF"/>
</svg>`);
}

function badgeSvg(size) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
  <rect x="4" y="4" width="24" height="24" rx="8" fill="none" stroke="#FFFFFF" stroke-width="3"/>
  <rect x="11" y="11" width="10" height="10" rx="3" fill="#FFFFFF"/>
</svg>`);
}

const ICONS = [
  { file: 'icon-192.png', svg: markSvg({ size: 192, roundedTile: true }) },
  { file: 'icon-512.png', svg: markSvg({ size: 512, roundedTile: true }) },
  // Smaller white square keeps the mark inside the maskable safe zone.
  { file: 'maskable-512.png', svg: markSvg({ size: 512, roundedTile: false, scale: 0.8 }) },
  { file: 'apple-touch-icon.png', svg: markSvg({ size: 180, roundedTile: false }) },
  { file: 'badge-96.png', svg: badgeSvg(96) },
];

await mkdir(OUT_DIR, { recursive: true });
for (const icon of ICONS) {
  await sharp(icon.svg).png().toFile(path.join(OUT_DIR, icon.file));
  console.log(`wrote public/icons/${icon.file}`);
}
