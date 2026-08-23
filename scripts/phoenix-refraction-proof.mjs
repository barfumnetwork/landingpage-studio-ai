/**
 * Capture the single FLIGHT refraction proof and measure A / B / C on pixels.
 *
 *   node scripts/phoenix-refraction-proof.mjs [outDir]
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const out = process.argv[2] ?? '/tmp/phoenix-refraction';
const origin = process.env.LAB_ORIGIN ?? 'http://127.0.0.1:5173';
const WIDTH = 1440;
const HEIGHT = 900;

async function shot(page, hallOnly) {
  await page.evaluate((hide) => {
    window.__PHOENIX_HALL_ONLY__ = hide;
  }, hallOnly);
  await page.waitForTimeout(320);
  return page.screenshot({ type: 'png' });
}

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
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${origin}/phoenix-lab.html?t=0.35`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(5600);
  const frame = await page.evaluate(() =>
    typeof window.__PHOENIX_FRAME__ === 'function' ? window.__PHOENIX_FRAME__() : null,
  );
  const withBird = await shot(page, false);
  const hall = await shot(page, true);
  await browser.close();

  const proofPath = join(out, 'FLIGHT-REFRACTION-PROOF.png');
  const hallPath = join(out, 'FLIGHT-HALL-ONLY.png');
  writeFileSync(proofPath, withBird);
  writeFileSync(hallPath, hall);
  writeFileSync(join(out, 'frame.json'), JSON.stringify({ frame, errors: errors.slice(0, 8) }, null, 2));

  const py = spawnSync(
    'python3',
    [join(process.cwd(), 'scripts/measure-refraction-proof.py'), proofPath, hallPath, join(out, 'frame.json'), join(out, 'pixels.json')],
    { encoding: 'utf8' },
  );
  if (py.stdout) process.stdout.write(py.stdout);
  if (py.stderr) process.stderr.write(py.stderr);
  if (py.status !== 0) process.exit(py.status ?? 1);
  console.log(`Wrote ${proofPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
