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
import { kubiSvg } from '../src/kubi';

interface Icon {
  file: string;
  size: number;
  svg: string;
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
