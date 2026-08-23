/**
 * Phase 18 cinematic QA: named beats + real scroll strip.
 *
 *   LAB_ORIGIN=http://127.0.0.1:5173 node scripts/phoenix-cinematic-qa.mjs
 */
import { existsSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.env.QA_OUT ?? '/tmp/phoenix-qa';
const artifacts = '/opt/cursor/artifacts/phoenix-visual-qa';
const origin = process.env.LAB_ORIGIN ?? 'http://127.0.0.1:5173';
const named = [
  [0.0, 'awaken'],
  [0.35, 'flight'],
  [0.55, 'feather'],
  [0.75, 'infinity'],
  [1.0, 'rebirth'],
];
const sizes = [
  { tag: '1440', width: 1440, height: 900 },
  { tag: '390', width: 390, height: 844 },
  { tag: '430', width: 430, height: 932 },
  { tag: '375', width: 375, height: 812 },
];

async function main() {
  mkdirSync(out, { recursive: true });
  mkdirSync(artifacts, { recursive: true });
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
  const report = { origin, frames: [], errors: [], cine: null, renderer: null };

  for (const size of sizes) {
    const page = await browser.newPage({ viewport: size });
    page.on('pageerror', (e) => report.errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') report.errors.push(m.text());
    });
    for (const [t, name] of named) {
      await page.goto(`${origin}/phoenix-lab.html?t=${t}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(4800);
      const frame = await page.evaluate(() =>
        typeof window.__PHOENIX_FRAME__ === 'function' ? window.__PHOENIX_FRAME__() : null,
      );
      const cine = await page.evaluate(() => window.__PHOENIX_CINE__ ?? null);
      const file = `${size.tag}-${name}.png`;
      const dest = join(out, file);
      await page.screenshot({ path: dest });
      copyFileSync(dest, join(artifacts, file));
      report.frames.push({ file, size: size.tag, t, frame, cine });
      if (frame) {
        const box = (b) => `x[${b.minX.toFixed(2)},${b.maxX.toFixed(2)}] y[${b.minY.toFixed(2)},${b.maxY.toFixed(2)}]`;
        console.log(`${file} fill=${frame.fill.toFixed(3)} ${box(frame.ndc)} feather ${box(frame.feather)}`);
      }
    }
    await page.close();
  }

  const scrollPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await scrollPage.goto(`${origin}/phoenix-lab.html?scroll=1`, { waitUntil: 'networkidle' });
  await scrollPage.waitForTimeout(4200);
  report.cine = await scrollPage.evaluate(() => window.__PHOENIX_CINE__ ?? null);
  report.renderer = await scrollPage.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl');
    return {
      vendor: gl?.getParameter(gl.VENDOR) ?? null,
      renderer: gl?.getParameter(gl.RENDERER) ?? null,
      hasScrollTrigger: Boolean(window.__PHOENIX_CINE__?.hasScrollTrigger),
    };
  });
  const stripNames = [];
  for (let i = 0; i <= 10; i += 1) {
    const t = i / 10;
    await scrollPage.evaluate((progress) => {
      const span = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo(0, span * progress);
    }, t);
    await scrollPage.waitForTimeout(700);
    const name = `scroll-${String(i * 10).padStart(3, '0')}.png`;
    const dest = join(out, name);
    await scrollPage.screenshot({ path: dest });
    copyFileSync(dest, join(artifacts, name));
    stripNames.push(name);
    const frame = await scrollPage.evaluate(() =>
      typeof window.__PHOENIX_FRAME__ === 'function' ? window.__PHOENIX_FRAME__() : null,
    );
    report.frames.push({ file: name, t, frame });
    console.log(`scroll ${i * 10}% time=${frame?.time?.toFixed(3) ?? '?'}`);
  }
  await scrollPage.close();
  await browser.close();

  writeFileSync(join(out, 'phase18-report.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(artifacts, 'phase18-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ cine: report.cine, renderer: report.renderer, errors: report.errors.slice(0, 6) }, null, 2));
  console.log(`Wrote ${out}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
