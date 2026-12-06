// Renders the app icons from the Kubi SVG (src/kubi.ts, BJ-339) into app/assets/images/.
// Usage: npm run icons -w @bokstavsjakt/content
//
// Rasterising uses Playwright's Chromium, a developer tool that is installed globally in the build
// container (also used for screenshots); it is not a project dependency and never ships. The PNGs
// are committed, so nothing else needs it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { AVATAR_PALETTE } from '../src/avatars';
import { kubiSvg, type KubiPalette } from '../src/kubi';

interface Icon {
  file: string;
  size: number;
  svg: string;
}

/**
 * Android 13 themed icon (adaptive `monochromeImage`): the launcher only reads the alpha channel
 * and tints it. Kubi is drawn white with black outlines and features and used as a luminance mask,
 * so the cube is solid and the outlines, eyes and mouth are cut out (transparent).
 */
function monochrome(padding: number): string {
  const mask: KubiPalette = {
    dalarod: '#fff',
    allmogebla: '#fff',
    vete: '#fff',
    lov: '#fff',
    linne: '#fff',
    tjara: '#000',
  };
  const drawing = kubiSvg('wink', { padding, palette: mask });
  const box = /viewBox="([^"]+)"/.exec(drawing)?.[1] ?? '0 0 120 120';
  // The shapes go straight into the mask (a nested <svg> would be re-laid out by the mask).
  const shapes = drawing.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">` +
    `<defs><mask id="kubi" maskUnits="userSpaceOnUse" x="-1000" y="-1000" width="3000" height="3000">${shapes}</mask></defs>` +
    `<rect x="-1000" y="-1000" width="3000" height="3000" fill="#000" mask="url(#kubi)"/>` +
    `</svg>`
  );
}

const ICONS: Icon[] = [
  // Legacy / iOS icon: full bleed Linne background, Kubi with a little air around it.
  {
    file: 'icon.png',
    size: 1024,
    svg: kubiSvg('wink', { padding: 16, background: AVATAR_PALETTE.linne }),
  },
  // Android adaptive icon foreground: transparent, Kubi inside the 66 % safe zone.
  { file: 'adaptive-icon.png', size: 1024, svg: kubiSvg('wink', { padding: 46 }) },
  // Android 13 themed (monochrome) icon: the same safe zone, alpha only.
  { file: 'monochrome-icon.png', size: 1024, svg: monochrome(46) },
  // Splash screen (expo-splash-screen): Kubi idle on a transparent square; app.json sets the
  // background (Linne, dark: the dark theme background) and the on-screen width.
  { file: 'splash-icon.png', size: 1024, svg: kubiSvg('idle', { padding: 4 }) },
  {
    file: 'favicon.png',
    size: 48,
    svg: kubiSvg('idle', { padding: 2, background: AVATAR_PALETTE.linne }),
  },
];

interface Page {
  setContent(html: string): Promise<void>;
  screenshot(o: { omitBackground: boolean; clip: object }): Promise<Buffer>;
}
interface Browser {
  newPage(o: { viewport: { width: number; height: number } }): Promise<Page>;
  close(): Promise<void>;
}

async function main(): Promise<void> {
  const tool = 'playwright'; // resolved at run time; see the header comment
  const { chromium } = createRequire(__filename)(tool) as {
    chromium: { launch(): Promise<Browser> };
  };
  const out = join(__dirname, '../../../app/assets/images');
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const icon of ICONS) {
      const page = await browser.newPage({ viewport: { width: icon.size, height: icon.size } });
      const svg = icon.svg.replace('<svg ', `<svg width="${icon.size}" height="${icon.size}" `);
      await page.setContent(
        `<html><body style="margin:0;background:transparent">${svg}</body></html>`,
      );
      const png = await page.screenshot({
        omitBackground: true,
        clip: { x: 0, y: 0, width: icon.size, height: icon.size },
      });
      writeFileSync(join(out, icon.file), png);
      process.stdout.write(`wrote ${icon.file} (${icon.size}px, ${png.length} bytes)\n`);
    }
  } finally {
    await browser.close();
  }
}

void main();
