// Paints the app icons with the game's own painting code (src/paint.ts).
// Usage: npm i --no-save playwright && npx playwright install chromium && npm run icons
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const RES = 'android/app/src/main/res';
const DENSITIES = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

// [file, pixels, shape]. "bleed" keeps the idol inside the middle two thirds,
// because launchers crop adaptive icons to their own shape.
const icons = [
  ['public/icons/icon-192.png', 192, 'square'],
  ['public/icons/icon-512.png', 512, 'square'],
];
for (const [name, px] of Object.entries(DENSITIES)) {
  const dir = path.join(RES, `mipmap-${name}`);
  icons.push([path.join(dir, 'ic_launcher.png'), px, 'square']);
  icons.push([path.join(dir, 'ic_launcher_round.png'), px, 'round']);
  icons.push([path.join(dir, 'ic_launcher_foreground.png'), px * 2.25, 'bleed']);
}

/** Runs in the page: paints one icon and returns it as a PNG data URL. */
async function paint([size, shape]) {
  const { glow, idol, rays, rng, vgrad } = await import('/src/paint.ts');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.scale(size / 512, size / 512);
  if (shape === 'round') {
    c.beginPath();
    c.arc(256, 256, 256, 0, 7);
    c.clip();
  }
  c.fillStyle = vgrad(c, 0, 512, [[0, '#2a1a4e'], [0.42, '#a8405a'], [0.66, '#f08a3c'], [1, '#3a1810']]);
  c.fillRect(0, 0, 512, 512);
  rays(c, rng(4), 256, 250, 420, 0, Math.PI * 2, 18, '255,214,130', 0.35);
  glow(c, 256, 250, 260, '255,220,140', 0.95);
  const h = shape === 'bleed' ? 270 : 350;
  const base = 256 + h * 0.52;
  // Stone step under the idol.
  c.fillStyle = vgrad(c, base - 6, 512, [[0, '#6b3a22'], [0.25, '#3a1c12'], [1, '#140b05']]);
  c.fillRect(0, base - 6, 512, 512);
  c.fillStyle = 'rgba(255,214,140,0.7)';
  c.fillRect(0, base - 6, 512, 4);
  idol(c, 256, base, h);
  return canvas.toDataURL('image/png');
}

(async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ logLevel: 'error', server: { port: 5299 } });
  await server.listen();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(server.resolvedUrls.local[0]);
    for (const [file, size, shape] of icons) {
      const url = await page.evaluate(paint, [size, shape]);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
      console.log('wrote', file);
    }
  } finally {
    await browser.close();
    await server.close();
  }
})();
