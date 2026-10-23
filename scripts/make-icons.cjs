// Renders the app icon (golden idol on temple stone) to PNGs with Playwright.
// Usage: node scripts/make-icons.cjs   (needs a Chromium for Playwright)
const path = require('path');
const fs = require('fs');
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }

const draw = (size) => `
const c = document.createElement('canvas'); c.width = c.height = ${size};
document.body.appendChild(c);
const g = c.getContext('2d'); const s = ${size} / 512; g.scale(s, s);
const bg = g.createRadialGradient(256, 220, 40, 256, 256, 360);
bg.addColorStop(0, '#5a3d1c'); bg.addColorStop(1, '#140b05');
g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 4;
for (let y = 0; y < 512; y += 64) for (let x = (y / 64) % 2 ? -48 : 0; x < 512; x += 96) g.strokeRect(x, y, 96, 64);
const gold = g.createRadialGradient(220, 190, 20, 256, 256, 170);
gold.addColorStop(0, '#fff1b8'); gold.addColorStop(0.45, '#e2a93c'); gold.addColorStop(1, '#6e4510');
g.fillStyle = gold;
g.beginPath(); g.moveTo(256, 92); g.bezierCurveTo(370, 92, 380, 200, 372, 270);
g.bezierCurveTo(362, 360, 310, 420, 256, 420); g.bezierCurveTo(202, 420, 150, 360, 140, 270);
g.bezierCurveTo(132, 200, 142, 92, 256, 92); g.fill();
g.fillStyle = 'rgba(60,30,5,0.85)';
g.beginPath(); g.ellipse(208, 230, 30, 14, -0.15, 0, 7); g.ellipse(304, 230, 30, 14, 0.15, 0, 7); g.fill();
g.fillRect(246, 240, 20, 70); g.fillRect(212, 340, 88, 16);
const ball = g.createRadialGradient(360, 380, 6, 372, 392, 48);
ball.addColorStop(0, '#fff'); ball.addColorStop(0.4, '#c9d0d6'); ball.addColorStop(1, '#3a3f44');
g.fillStyle = ball; g.beginPath(); g.arc(372, 392, 46, 0, 7); g.fill();
`;

(async () => {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage();
  const outs = [
    ['public/icons/icon-192.png', 192],
    ['public/icons/icon-512.png', 512],
  ];
  const res = 'android/app/src/main/res';
  const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, px] of Object.entries(dens)) {
    if (fs.existsSync(path.join(res, `mipmap-${d}`))) {
      outs.push([path.join(res, `mipmap-${d}`, 'ic_launcher.png'), px]);
      outs.push([path.join(res, `mipmap-${d}`, 'ic_launcher_round.png'), px]);
      outs.push([path.join(res, `mipmap-${d}`, 'ic_launcher_foreground.png'), Math.round(px * 2.25)]);
    }
  }
  for (const [file, size] of outs) {
    await page.setContent('<body style="margin:0"></body>');
    await page.evaluate(draw(size));
    const data = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
    console.log('wrote', file);
  }
  await browser.close();
})();
