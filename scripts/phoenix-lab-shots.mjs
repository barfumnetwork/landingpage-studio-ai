/**
 * Screenshots the film from the Vite lab at forced cinematic times.
 *
 *   node scripts/phoenix-lab-shots.mjs [outDir] [widthxheight ...]
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? '/tmp/phoenix-lab';
const sizes = (process.argv.length > 3 ? process.argv.slice(3) : ['1440x900', '390x844']).map((s) => {
  const [w, h] = s.split('x').map(Number);
  return { width: w, height: h };
});
const origin = process.env.LAB_ORIGIN ?? 'http://127.0.0.1:5173';
const beats = process.env.BEATS
  ? process.env.BEATS.split(',').map(Number)
  : [0.05, 0.24, 0.44, 0.62, 0.76, 0.95];

async function main() {
  mkdirSync(out, { recursive: true });
  const playwright = await import('playwright');
  const chromePath =
    process.env.CHROME_PATH ??
    ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'].find((p) =>
      existsSync(p),
    );
  const browser = await playwright.chromium.launch({
    headless: true,
    executablePath: chromePath,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const errors = [];
  for (const size of sizes) {
    const page = await browser.newPage({ viewport: size });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      const text = m.text();
      if (m.type() === 'error') errors.push(text);
      if (text.includes('[phoenix]')) console.log(text);
    });
    for (const t of beats) {
      await page.goto(`${origin}/phoenix-lab.html?t=${t}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(5200);
      const frame = await page.evaluate(() =>
        typeof window.__PHOENIX_FRAME__ === 'function' ? window.__PHOENIX_FRAME__() : null,
      );
      const name = `${size.width}-${String(Math.round(t * 100)).padStart(2, '0')}`;
      await page.screenshot({ path: join(out, `${name}.png`) });
      if (frame) {
        const { ndc, fill, distance, feather, featherDist, eye } = frame;
        const box = (b) => `x[${b.minX.toFixed(2)},${b.maxX.toFixed(2)}] y[${b.minY.toFixed(2)},${b.maxY.toFixed(2)}]`;
        console.log(
          `${name} fill=${fill.toFixed(3)} dist=${distance.toFixed(1)} bird ${box(ndc)}\n` +
            `      feather d=${featherDist.toFixed(1)} ${box(feather)}` +
            ` eye=(${eye.x.toFixed(1)},${eye.y.toFixed(1)},${eye.z.toFixed(1)})`,
        );
      }
    }
    await page.close();
  }
  await browser.close();
  if (errors.length) console.log('errors:', errors.slice(0, 8).join(' | '));
  console.log(`Wrote ${out}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
